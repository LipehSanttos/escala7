-- ==============================================================================
-- ESCALA7 - SCHEMA DO BANCO DE DADOS SUPABASE (POSTGRESQL) COM RLS ESTRITO
-- Sistema de Gestão de Escalas Eclesiásticas para a Igreja Adventista do Sétimo Dia
-- ==============================================================================
-- Segurança:
--   * Autenticação exclusivamente via Supabase Auth (auth.users — E-mail/Senha + Google OAuth)
--   * Nenhuma senha em texto puro ou hash manual em tabelas públicas
--   * Privilégios (system_role e is_department_leader) 100% no banco de dados
--   * Visitantes (anon) não possuem permissão de leitura na tabela public.members
-- ==============================================================================

-- 1. EXTENSÕES
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 2. TABELAS PRINCIPAIS
-- ==============================================================================

-- 2.1 Informações Institucionais da Igreja
CREATE TABLE IF NOT EXISTS public.churches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    district TEXT DEFAULT 'Distrito Central',
    city TEXT DEFAULT '',
    state VARCHAR(2) DEFAULT 'BR',
    logo_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.2 Departamentos / Ministérios da IASD
CREATE TABLE IF NOT EXISTS public.departments (
    id TEXT PRIMARY KEY, -- ex: 'diaconato', 'sonoplastia', 'recepcao'
    name TEXT NOT NULL,
    color VARCHAR(20) NOT NULL DEFAULT '#002F6C',
    icon VARCHAR(50) NOT NULL DEFAULT 'Calendar',
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.3 Funções Técnicas / Cargos por Departamento
CREATE TABLE IF NOT EXISTS public.roles (
    id TEXT PRIMARY KEY,
    department_id TEXT NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.4 Membros e Voluntários (vinculados ao Supabase Auth via auth_user_id)
CREATE TABLE IF NOT EXISTS public.members (
    id TEXT PRIMARY KEY DEFAULT ('m_' || encode(gen_random_bytes(6), 'hex')),
    auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    phone VARCHAR(25) DEFAULT '',
    email TEXT DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    system_role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (system_role IN ('member', 'leader', 'admin')),
    is_leader BOOLEAN NOT NULL DEFAULT FALSE,
    is_child BOOLEAN NOT NULL DEFAULT FALSE,
    parent_id TEXT REFERENCES public.members(id) ON DELETE SET NULL, -- Responsável principal (compatibilidade)
    leader_status VARCHAR(20) NOT NULL DEFAULT 'none' CHECK (leader_status IN ('none', 'pending', 'approved')),
    leader_nominated_by TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.5 Vínculo de Menores de Idade com 1 ou mais Responsáveis (ex.: pai e mãe)
CREATE TABLE IF NOT EXISTS public.member_guardians (
    child_id TEXT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    guardian_id TEXT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    relationship TEXT NOT NULL DEFAULT 'Responsável',
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (child_id, guardian_id),
    CHECK (child_id <> guardian_id)
);

-- 2.6 Vínculo de Membros com Departamentos (com definição de liderança)
CREATE TABLE IF NOT EXISTS public.member_departments (
    member_id TEXT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    department_id TEXT NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
    is_department_leader BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (member_id, department_id)
);

-- 2.7 Vínculo de Membros com Funções / Cargos Habilitados
CREATE TABLE IF NOT EXISTS public.member_roles (
    member_id TEXT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (member_id, role_id)
);

-- 2.8 Escalas Mensais por Departamento
CREATE TABLE IF NOT EXISTS public.schedules (
    id TEXT PRIMARY KEY DEFAULT ('sch_' || encode(gen_random_bytes(6), 'hex')),
    department_id TEXT NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    month_year VARCHAR(7) NOT NULL, -- formato 'YYYY-MM'
    author_name TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.9 Itens / Alocações dos Cultos
CREATE TABLE IF NOT EXISTS public.schedule_items (
    id TEXT PRIMARY KEY DEFAULT ('item_' || encode(gen_random_bytes(6), 'hex')),
    schedule_id TEXT NOT NULL REFERENCES public.schedules(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    service_type VARCHAR(100) NOT NULL DEFAULT 'Culto de Sábado',
    role_id TEXT NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    member_id TEXT REFERENCES public.members(id) ON DELETE SET NULL,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.10 Solicitações de Troca e Avisos de Ausência
CREATE TABLE IF NOT EXISTS public.schedule_requests (
    id TEXT PRIMARY KEY DEFAULT ('req_' || encode(gen_random_bytes(6), 'hex')),
    schedule_item_id TEXT NOT NULL REFERENCES public.schedule_items(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    request_type VARCHAR(20) NOT NULL CHECK (request_type IN ('swap', 'absence')),
    target_member_id TEXT REFERENCES public.members(id) ON DELETE SET NULL,
    reason TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 3. ÍNDICES E UNICIDADE
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_members_phone ON public.members(phone);
CREATE INDEX IF NOT EXISTS idx_members_auth_user_id ON public.members(auth_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_phone_adults
    ON public.members(phone)
    WHERE is_child = FALSE AND phone IS NOT NULL AND phone <> '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_email_unique
    ON public.members(lower(email))
    WHERE email IS NOT NULL AND email <> '';
CREATE INDEX IF NOT EXISTS idx_member_guardians_child ON public.member_guardians(child_id);
CREATE INDEX IF NOT EXISTS idx_member_guardians_guardian ON public.member_guardians(guardian_id);
CREATE INDEX IF NOT EXISTS idx_schedules_dept_month ON public.schedules(department_id, month_year);
CREATE INDEX IF NOT EXISTS idx_schedule_items_schedule_date ON public.schedule_items(schedule_id, date);
CREATE INDEX IF NOT EXISTS idx_schedule_items_member_date ON public.schedule_items(member_id, date);
CREATE INDEX IF NOT EXISTS idx_requests_status ON public.schedule_requests(status);

-- ==============================================================================
-- 4. FUNÇÕES AUXILIARES DE AUTORIZAÇÃO (SECURITY DEFINER)
-- ==============================================================================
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

-- ==============================================================================
-- 5. POLÍTICAS DE ROW LEVEL SECURITY (RLS) ESTRITAS
-- ==============================================================================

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

-- 5.1 IGREJA: leitura pública; modificação exclusiva de admin
DROP POLICY IF EXISTS "Leitura pública dos dados institucionais da igreja" ON public.churches;
DROP POLICY IF EXISTS "Modificação institucional exclusiva para admin" ON public.churches;

CREATE POLICY "Leitura pública dos dados institucionais da igreja"
ON public.churches FOR SELECT
USING (true);

CREATE POLICY "Modificação institucional exclusiva para admin"
ON public.churches FOR ALL
TO authenticated
USING (public.is_system_admin())
WITH CHECK (public.is_system_admin());

-- 5.2 DEPARTAMENTOS E FUNÇÕES
DROP POLICY IF EXISTS "Leitura pública de departamentos" ON public.departments;
DROP POLICY IF EXISTS "Admin gerencia departamentos" ON public.departments;
DROP POLICY IF EXISTS "Leitura pública de funções técnicas" ON public.roles;
DROP POLICY IF EXISTS "Liderança gerencia funções técnicas" ON public.roles;

CREATE POLICY "Leitura pública de departamentos"
ON public.departments FOR SELECT
USING (true);

CREATE POLICY "Admin gerencia departamentos"
ON public.departments FOR ALL
TO authenticated
USING (public.is_system_admin())
WITH CHECK (public.is_system_admin());

CREATE POLICY "Leitura pública de funções técnicas"
ON public.roles FOR SELECT
USING (true);

CREATE POLICY "Liderança gerencia funções técnicas"
ON public.roles FOR ALL
TO authenticated
USING (public.is_department_leader(department_id))
WITH CHECK (public.is_department_leader(department_id));

-- 5.3 MEMBROS: ZERO acesso para anon (proteção de telefones e e-mails)
DROP POLICY IF EXISTS "Visualização de membros para escalas" ON public.members;
DROP POLICY IF EXISTS "Gerenciamento de membros por liderança autenticada" ON public.members;
DROP POLICY IF EXISTS "Usuários autenticados leem membros" ON public.members;
DROP POLICY IF EXISTS "Liderança gerencia membros" ON public.members;

CREATE POLICY "Usuários autenticados leem membros"
ON public.members FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Liderança gerencia membros"
ON public.members FOR ALL
TO authenticated
USING (public.is_any_leader())
WITH CHECK (public.is_any_leader());

-- 5.4 RESPONSÁVEIS DE MENORES
DROP POLICY IF EXISTS "Autenticados leem responsáveis" ON public.member_guardians;
DROP POLICY IF EXISTS "Liderança gerencia responsáveis" ON public.member_guardians;

CREATE POLICY "Autenticados leem responsáveis"
ON public.member_guardians FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Liderança gerencia responsáveis"
ON public.member_guardians FOR ALL
TO authenticated
USING (public.is_any_leader())
WITH CHECK (public.is_any_leader());

-- 5.5 VÍNCULOS DE DEPARTAMENTOS E FUNÇÕES
DROP POLICY IF EXISTS "Leitura de vínculos de departamentos" ON public.member_departments;
DROP POLICY IF EXISTS "Gerenciamento de vínculos de departamentos por liderança" ON public.member_departments;
DROP POLICY IF EXISTS "Leitura de funções habilitadas de membros" ON public.member_roles;
DROP POLICY IF EXISTS "Gerenciamento de funções de membros por liderança" ON public.member_roles;

CREATE POLICY "Leitura de vínculos de departamentos"
ON public.member_departments FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Gerenciamento de vínculos de departamentos por liderança"
ON public.member_departments FOR ALL
TO authenticated
USING (public.is_any_leader())
WITH CHECK (public.is_any_leader());

CREATE POLICY "Leitura de funções habilitadas de membros"
ON public.member_roles FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Gerenciamento de funções de membros por liderança"
ON public.member_roles FOR ALL
TO authenticated
USING (public.is_any_leader())
WITH CHECK (public.is_any_leader());

-- 5.6 ESCALAS: leitura pública apenas de publicadas; gravação restrita ao líder do departamento
DROP POLICY IF EXISTS "Leitura pública de escalas publicadas" ON public.schedules;
DROP POLICY IF EXISTS "Gerenciamento de escalas por liderança autenticada" ON public.schedules;

CREATE POLICY "Leitura pública de escalas publicadas"
ON public.schedules FOR SELECT
USING (status = 'published' OR public.is_department_leader(department_id));

CREATE POLICY "Gerenciamento de escalas por liderança autenticada"
ON public.schedules FOR ALL
TO authenticated
USING (public.is_department_leader(department_id))
WITH CHECK (public.is_department_leader(department_id));

-- 5.7 ITENS DA ESCALA
DROP POLICY IF EXISTS "Leitura pública de itens de escalas publicadas" ON public.schedule_items;
DROP POLICY IF EXISTS "Gerenciamento de itens por liderança autenticada" ON public.schedule_items;

CREATE POLICY "Leitura pública de itens de escalas publicadas"
ON public.schedule_items FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.schedules s
        WHERE s.id = schedule_items.schedule_id
          AND (s.status = 'published' OR public.is_department_leader(s.department_id))
    )
);

CREATE POLICY "Gerenciamento de itens por liderança autenticada"
ON public.schedule_items FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.schedules s
        WHERE s.id = schedule_items.schedule_id
          AND public.is_department_leader(s.department_id)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.schedules s
        WHERE s.id = schedule_items.schedule_id
          AND public.is_department_leader(s.department_id)
    )
);

-- 5.8 SOLICITAÇÕES DE TROCA E AUSÊNCIA
DROP POLICY IF EXISTS "Leitura de solicitações de troca" ON public.schedule_requests;
DROP POLICY IF EXISTS "Criação de solicitações de troca" ON public.schedule_requests;
DROP POLICY IF EXISTS "Revisão de solicitações pela liderança" ON public.schedule_requests;

CREATE POLICY "Leitura de solicitações de troca"
ON public.schedule_requests FOR SELECT
TO authenticated
USING (
    member_id = public.current_member_id()
    OR target_member_id = public.current_member_id()
    OR public.is_any_leader()
);

CREATE POLICY "Criação de solicitações de troca"
ON public.schedule_requests FOR INSERT
TO authenticated
WITH CHECK (
    member_id = public.current_member_id()
    OR EXISTS (
        SELECT 1 FROM public.member_guardians mg
        WHERE mg.child_id = schedule_requests.member_id
          AND mg.guardian_id = public.current_member_id()
    )
);

CREATE POLICY "Revisão de solicitações pela liderança"
ON public.schedule_requests FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.schedule_items si
        JOIN public.schedules s ON s.id = si.schedule_id
        WHERE si.id = schedule_requests.schedule_item_id
          AND public.is_department_leader(s.department_id)
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.schedule_items si
        JOIN public.schedules s ON s.id = si.schedule_id
        WHERE si.id = schedule_requests.schedule_item_id
          AND public.is_department_leader(s.department_id)
    )
);

-- ==============================================================================
-- 6. PERMISSÕES MÍNIMAS (PRINCÍPIO DO MENOR PRIVILÉGIO)
-- ==============================================================================
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;

-- Revoga privilégios excessivos do papel anônimo
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- Visitantes anônimos só podem ler dados públicos não sensíveis (NUNCA public.members)
GRANT SELECT ON public.churches, public.departments, public.roles, public.schedules, public.schedule_items TO anon;

-- Usuários autenticados operam sob as políticas RLS acima
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Backend privilegiado (service_role) mantém acesso administrativo
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO postgres, service_role;

-- ==============================================================================
-- 7. SEED INICIAL COM OS MINISTÉRIOS OFICIAIS DA IASD
-- ==============================================================================
INSERT INTO public.churches (name, district, city, state)
SELECT 'Igreja Adventista do Sétimo Dia', 'Distrito Central', 'Central', 'BR'
WHERE NOT EXISTS (SELECT 1 FROM public.churches);

INSERT INTO public.departments (id, name, color, icon, description)
VALUES
    ('diaconato', 'Diaconato', '#0F4C81', 'ShieldCheck', 'Serviço aos membros, ordem do templo, acolhimento e santa ceia'),
    ('sonoplastia', 'Sonoplastia e Mídia', '#1E3A8A', 'Radio', 'Mesa de áudio, projeção de slides, iluminação e transmissão'),
    ('recepcao', 'Recepção', '#047857', 'Users', 'Boas-vindas calorosas aos visitantes e membros na entrada do templo'),
    ('escola_sabatina', 'Escola Sabatina', '#B45309', 'BookOpen', 'Direção da programação matinal, louvor e professores das classes bíblicas'),
    ('musica', 'Música e Louvor', '#6D28D9', 'Music', 'Dirigentes de louvor congregacional, instrumentistas e sonoplastia musical'),
    ('ancionato', 'Ancionato / Plataforma', '#002F6C', 'Award', 'Liderança espiritual, ancião do dia, pregação e oração intercessória')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.roles (id, department_id, name, description)
VALUES
    ('role_diac_diacono', 'diaconato', 'Diácono', 'Ordem do templo e recolhimento de dízimos e ofertas'),
    ('role_diac_diaconisa', 'diaconato', 'Diaconisa', 'Acolhimento na nave e preparo do santuário'),
    ('role_diac_acolhimento', 'diaconato', 'Acolhimento da Entrada', 'Recepção de membros na porta'),
    ('role_sono_som', 'sonoplastia', 'Mesa de Som', 'Operação de áudio, microfones e equalização'),
    ('role_sono_slides', 'sonoplastia', 'Projeção de Slides', 'Hinos congregacionais, vídeos e sermão'),
    ('role_sono_transmissao', 'sonoplastia', 'Transmissão Online', 'Operação de câmeras e live stream'),
    ('role_recepcao', 'recepcao', 'Recepção', 'Boas-vindas e acolhimento aos membros e visitantes'),
    ('role_es_direcao', 'escola_sabatina', 'Direção da Escola Sabatina', 'Abertura, carta missionária e testemunho'),
    ('role_es_professor', 'escola_sabatina', 'Professor da Lição', 'Ensino da lição bíblica na classe'),
    ('role_mus_dirigente', 'musica', 'Dirigente de Louvor', 'Condução dos cânticos e adoração congregacional'),
    ('role_mus_teclado', 'musica', 'Pianista / Tecladista', 'Acompanhamento harmônico dos hinos'),
    ('role_anc_dia', 'ancionato', 'Ancião do Dia', 'Coordenação geral dos cultos e plataforma')
ON CONFLICT (id) DO NOTHING;
