-- ==============================================================================
-- ESCALA7 - MIGRAÇÃO V2: AUTENTICAÇÃO SUPABASE AUTH, PRIVILÉGIOS NO BANCO E RLS
-- ==============================================================================
-- Execute este script no SQL Editor do Supabase em projetos JÁ EXISTENTES.
-- Ele é idempotente (pode ser executado com segurança mais de uma vez).
-- ==============================================================================

-- 1. Adicionar colunas de autenticação e papel de sistema em public.members
ALTER TABLE public.members
    ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.members
    ADD COLUMN IF NOT EXISTS system_role VARCHAR(20) NOT NULL DEFAULT 'member';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'members_system_role_check'
    ) THEN
        ALTER TABLE public.members
            ADD CONSTRAINT members_system_role_check
            CHECK (system_role IN ('member', 'leader', 'admin'));
    END IF;
END $$;

-- Sincronizar líderes já existentes para system_role = 'leader' (preservando 'admin')
UPDATE public.members
SET system_role = 'leader'
WHERE is_leader = TRUE AND system_role = 'member';

-- Remover coluna legada de senha em texto puro (toda senha agora fica apenas em auth.users)
ALTER TABLE public.members DROP COLUMN IF EXISTS password_hash;
ALTER TABLE public.members DROP COLUMN IF EXISTS password;

-- 2. Criar tabela de múltiplos responsáveis para menores de idade
CREATE TABLE IF NOT EXISTS public.member_guardians (
    child_id TEXT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    guardian_id TEXT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    relationship TEXT NOT NULL DEFAULT 'Responsável',
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (child_id, guardian_id),
    CHECK (child_id <> guardian_id)
);

-- Migrar vínculos parent_id já existentes para public.member_guardians
INSERT INTO public.member_guardians (child_id, guardian_id, relationship, is_primary)
SELECT id, parent_id, 'Responsável', TRUE
FROM public.members
WHERE is_child = TRUE AND parent_id IS NOT NULL AND id <> parent_id
ON CONFLICT (child_id, guardian_id) DO NOTHING;

-- 3. Índices de integridade e performance
CREATE INDEX IF NOT EXISTS idx_members_auth_user_id ON public.members(auth_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_phone_adults
    ON public.members(phone)
    WHERE is_child = FALSE AND phone IS NOT NULL AND phone <> '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_email_unique
    ON public.members(lower(email))
    WHERE email IS NOT NULL AND email <> '';
CREATE INDEX IF NOT EXISTS idx_member_guardians_child ON public.member_guardians(child_id);
CREATE INDEX IF NOT EXISTS idx_member_guardians_guardian ON public.member_guardians(guardian_id);

-- 4. Funções auxiliares de autorização
CREATE OR REPLACE FUNCTION public.current_member_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM public.members WHERE auth_user_id = auth.uid() AND is_active = TRUE LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_system_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.members
        WHERE auth_user_id = auth.uid()
          AND system_role = 'admin'
          AND is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION public.is_any_leader()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.is_system_admin() OR EXISTS (
        SELECT 1
        FROM public.members m
        WHERE m.auth_user_id = auth.uid()
          AND m.is_active = TRUE
          AND (
              m.system_role = 'leader'
              OR m.is_leader = TRUE
              OR EXISTS (
                  SELECT 1 FROM public.member_departments md
                  WHERE md.member_id = m.id AND md.is_department_leader = TRUE
              )
          )
    );
$$;

CREATE OR REPLACE FUNCTION public.is_department_leader(target_dept_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.is_system_admin() OR EXISTS (
        SELECT 1
        FROM public.member_departments md
        JOIN public.members m ON m.id = md.member_id
        WHERE m.auth_user_id = auth.uid()
          AND m.is_active = TRUE
          AND md.department_id = target_dept_id
          AND md.is_department_leader = TRUE
    );
$$;

-- 5. Habilitar RLS em todas as tabelas e substituir políticas permissivas
ALTER TABLE public.churches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_requests ENABLE ROW LEVEL SECURITY;

-- Churches
DROP POLICY IF EXISTS "Leitura pública dos dados institucionais da igreja" ON public.churches;
DROP POLICY IF EXISTS "Modificação institucional exclusiva para admin" ON public.churches;
CREATE POLICY "Leitura pública dos dados institucionais da igreja" ON public.churches FOR SELECT USING (true);
CREATE POLICY "Modificação institucional exclusiva para admin" ON public.churches FOR ALL TO authenticated USING (public.is_system_admin()) WITH CHECK (public.is_system_admin());

-- Departments & Roles
DROP POLICY IF EXISTS "Leitura pública de departamentos" ON public.departments;
DROP POLICY IF EXISTS "Admin gerencia departamentos" ON public.departments;
CREATE POLICY "Leitura pública de departamentos" ON public.departments FOR SELECT USING (true);
CREATE POLICY "Admin gerencia departamentos" ON public.departments FOR ALL TO authenticated USING (public.is_system_admin()) WITH CHECK (public.is_system_admin());

DROP POLICY IF EXISTS "Leitura pública de funções técnicas" ON public.roles;
DROP POLICY IF EXISTS "Liderança gerencia funções técnicas" ON public.roles;
CREATE POLICY "Leitura pública de funções técnicas" ON public.roles FOR SELECT USING (true);
CREATE POLICY "Liderança gerencia funções técnicas" ON public.roles FOR ALL TO authenticated USING (public.is_department_leader(department_id)) WITH CHECK (public.is_department_leader(department_id));

-- Members (ZERO leitura anônima)
DROP POLICY IF EXISTS "Visualização de membros para escalas" ON public.members;
DROP POLICY IF EXISTS "Gerenciamento de membros por liderança autenticada" ON public.members;
DROP POLICY IF EXISTS "Usuários autenticados leem membros" ON public.members;
DROP POLICY IF EXISTS "Liderança gerencia membros" ON public.members;
CREATE POLICY "Usuários autenticados leem membros" ON public.members FOR SELECT TO authenticated USING (true);
CREATE POLICY "Liderança gerencia membros" ON public.members FOR ALL TO authenticated USING (public.is_any_leader()) WITH CHECK (public.is_any_leader());

-- Guardians
DROP POLICY IF EXISTS "Autenticados leem responsáveis" ON public.member_guardians;
DROP POLICY IF EXISTS "Liderança gerencia responsáveis" ON public.member_guardians;
CREATE POLICY "Autenticados leem responsáveis" ON public.member_guardians FOR SELECT TO authenticated USING (true);
CREATE POLICY "Liderança gerencia responsáveis" ON public.member_guardians FOR ALL TO authenticated USING (public.is_any_leader()) WITH CHECK (public.is_any_leader());

-- Member links
DROP POLICY IF EXISTS "Leitura de vínculos de departamentos" ON public.member_departments;
DROP POLICY IF EXISTS "Gerenciamento de vínculos de departamentos por liderança" ON public.member_departments;
CREATE POLICY "Leitura de vínculos de departamentos" ON public.member_departments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Gerenciamento de vínculos de departamentos por liderança" ON public.member_departments FOR ALL TO authenticated USING (public.is_any_leader()) WITH CHECK (public.is_any_leader());

DROP POLICY IF EXISTS "Leitura de funções habilitadas de membros" ON public.member_roles;
DROP POLICY IF EXISTS "Gerenciamento de funções de membros por liderança" ON public.member_roles;
CREATE POLICY "Leitura de funções habilitadas de membros" ON public.member_roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Gerenciamento de funções de membros por liderança" ON public.member_roles FOR ALL TO authenticated USING (public.is_any_leader()) WITH CHECK (public.is_any_leader());

-- Schedules
DROP POLICY IF EXISTS "Leitura pública de escalas publicadas" ON public.schedules;
DROP POLICY IF EXISTS "Gerenciamento de escalas por liderança autenticada" ON public.schedules;
CREATE POLICY "Leitura pública de escalas publicadas" ON public.schedules FOR SELECT USING (status = 'published' OR public.is_department_leader(department_id));
CREATE POLICY "Gerenciamento de escalas por liderança autenticada" ON public.schedules FOR ALL TO authenticated USING (public.is_department_leader(department_id)) WITH CHECK (public.is_department_leader(department_id));

-- Schedule items
DROP POLICY IF EXISTS "Leitura pública de itens de escalas publicadas" ON public.schedule_items;
DROP POLICY IF EXISTS "Gerenciamento de itens por liderança autenticada" ON public.schedule_items;
CREATE POLICY "Leitura pública de itens de escalas publicadas" ON public.schedule_items FOR SELECT USING (
    EXISTS (
        SELECT 1 FROM public.schedules s
        WHERE s.id = schedule_items.schedule_id
          AND (s.status = 'published' OR public.is_department_leader(s.department_id))
    )
);
CREATE POLICY "Gerenciamento de itens por liderança autenticada" ON public.schedule_items FOR ALL TO authenticated USING (
    EXISTS (
        SELECT 1 FROM public.schedules s
        WHERE s.id = schedule_items.schedule_id
          AND public.is_department_leader(s.department_id)
    )
) WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.schedules s
        WHERE s.id = schedule_items.schedule_id
          AND public.is_department_leader(s.department_id)
    )
);

-- Schedule requests
DROP POLICY IF EXISTS "Leitura de solicitações de troca" ON public.schedule_requests;
DROP POLICY IF EXISTS "Criação de solicitações de troca" ON public.schedule_requests;
DROP POLICY IF EXISTS "Revisão de solicitações pela liderança" ON public.schedule_requests;
CREATE POLICY "Leitura de solicitações de troca" ON public.schedule_requests FOR SELECT TO authenticated USING (
    member_id = public.current_member_id()
    OR target_member_id = public.current_member_id()
    OR public.is_any_leader()
);
CREATE POLICY "Criação de solicitações de troca" ON public.schedule_requests FOR INSERT TO authenticated WITH CHECK (
    member_id = public.current_member_id()
    OR EXISTS (
        SELECT 1 FROM public.member_guardians mg
        WHERE mg.child_id = schedule_requests.member_id
          AND mg.guardian_id = public.current_member_id()
    )
);
CREATE POLICY "Revisão de solicitações pela liderança" ON public.schedule_requests FOR UPDATE TO authenticated USING (
    EXISTS (
        SELECT 1
        FROM public.schedule_items si
        JOIN public.schedules s ON s.id = si.schedule_id
        WHERE si.id = schedule_requests.schedule_item_id
          AND public.is_department_leader(s.department_id)
    )
) WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.schedule_items si
        JOIN public.schedules s ON s.id = si.schedule_id
        WHERE si.id = schedule_requests.schedule_item_id
          AND public.is_department_leader(s.department_id)
    )
);

-- 6. Privilégios mínimos de schema/tabela
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
GRANT SELECT ON public.churches, public.departments, public.roles, public.schedules, public.schedule_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO postgres, service_role;

-- ==============================================================================
-- 7. PROMOVER O PRIMEIRO ADMINISTRADOR GERAL (EXECUTAR APÓS SEU PRIMEIRO LOGIN)
-- ==============================================================================
-- Substitua 'seu-email@exemplo.com' pelo seu e-mail cadastrado e execute:
--
-- UPDATE public.members
-- SET system_role = 'admin', is_leader = TRUE, leader_status = 'approved'
-- WHERE lower(email) = lower('seu-email@exemplo.com');
-- ==============================================================================
