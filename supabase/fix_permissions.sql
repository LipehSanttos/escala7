-- ==============================================================================
-- ESCALA7: CORREÇÃO SEGURA DE PERMISSÕES DO SCHEMA PUBLIC NO SUPABASE
-- ==============================================================================
-- Concede apenas o mínimo necessário:
--   * anon: somente leitura das tabelas públicas de escalas (NUNCA public.members)
--   * authenticated: acesso sujeito às políticas RLS
--   * service_role: acesso administrativo exclusivo do servidor Next.js
-- ==============================================================================

GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

GRANT SELECT ON public.churches, public.departments, public.roles, public.schedules, public.schedule_items TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO postgres, service_role;
