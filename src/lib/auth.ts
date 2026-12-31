import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export type SystemRole = "member" | "leader" | "admin";

export interface SessionUser {
  id: string;
  auth_user_id: string;
  name: string;
  email: string;
  phone: string;
  system_role: SystemRole;
  is_leader: boolean;
  is_general_admin: boolean;
  led_department_ids: string[];
  led_department_names: string[];
  is_author: boolean;
  authored_schedules_count: number;
  roles: {
    id: string;
    name: string;
    department_name: string;
    department_id: string;
  }[];
  dependent_ids: string[];
}

function generateMemberId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `m_${hex}`;
}

/**
 * Resolve o registro em `public.members` para o usuário autenticado no Supabase Auth.
 * - Se já houver vínculo via `auth_user_id`, retorna esse cadastro.
 * - Se o e-mail já existir em `public.members` (pré-cadastrado por um líder), vincula automaticamente.
 * - Caso contrário (auto-cadastro aberto), cria um novo cadastro como voluntário padrão (`system_role = 'member'`).
 */
export async function resolveOrCreateMemberForAuthUser(
  authUser: User
): Promise<SessionUser | null> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error(
      "Configuração incompleta no servidor: defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  const normalizedEmail = (authUser.email || "").trim().toLowerCase();

  // 1. Buscar pelo auth_user_id
  let { data: member } = await admin
    .from("members")
    .select("*")
    .eq("auth_user_id", authUser.id)
    .maybeSingle();

  // 2. Se não vinculado ainda, procurar por e-mail pré-cadastrado (apenas adulto sem auth_user_id)
  if (!member && normalizedEmail) {
    const { data: emailMatch } = await admin
      .from("members")
      .select("*")
      .ilike("email", normalizedEmail)
      .eq("is_child", false)
      .is("auth_user_id", null)
      .limit(1)
      .maybeSingle();

    if (emailMatch) {
      const { data: linked } = await admin
        .from("members")
        .update({
          auth_user_id: authUser.id,
          email: normalizedEmail,
          updated_at: new Date().toISOString(),
        })
        .eq("id", emailMatch.id)
        .select("*")
        .single();

      member = linked || emailMatch;
    }
  }

  // 3. Auto-cadastro aberto: cria perfil de voluntário padrão
  if (!member) {
    const metaName =
      (authUser.user_metadata?.full_name as string | undefined) ||
      (authUser.user_metadata?.name as string | undefined) ||
      (normalizedEmail ? normalizedEmail.split("@")[0] : "Novo Voluntário");

    const metaPhone = String(authUser.user_metadata?.phone || "").replace(/\D/g, "");
    let safePhone = "";
    if (metaPhone.length >= 10) {
      const { data: existingPhone } = await admin
        .from("members")
        .select("id")
        .eq("phone", metaPhone)
        .eq("is_child", false)
        .limit(1)
        .maybeSingle();
      if (!existingPhone) {
        safePhone = metaPhone;
      }
    }

    const newId = generateMemberId();
    const { data: created, error: createErr } = await admin
      .from("members")
      .insert({
        id: newId,
        auth_user_id: authUser.id,
        name: metaName.trim(),
        email: normalizedEmail,
        phone: safePhone,
        is_active: true,
        system_role: "member",
        is_leader: false,
        is_child: false,
        leader_status: "none",
        leader_nominated_by: "",
      })
      .select("*")
      .single();

    if (createErr || !created) {
      throw createErr || new Error("Não foi possível criar o perfil do membro.");
    }
    member = created;
  }

  // Contas inativas não têm sessão autorizada
  if (member.is_active === false) {
    return null;
  }

  const [rolesRes, deptsRes, allDeptsRes, schedCountRes, guardiansRes, legacyChildrenRes] =
    await Promise.all([
      admin.from("member_roles").select("role_id").eq("member_id", member.id),
      admin
        .from("member_departments")
        .select("department_id, is_department_leader")
        .eq("member_id", member.id),
      admin.from("departments").select("id, name"),
      admin
        .from("schedules")
        .select("id", { count: "exact", head: true })
        .eq("author_name", member.name),
      admin.from("member_guardians").select("child_id").eq("guardian_id", member.id),
      admin.from("members").select("id").eq("parent_id", member.id).eq("is_child", true),
    ]);

  const allDepts = allDeptsRes.data || [];
  const deptMap = new Map(allDepts.map((d: { id: string; name: string }) => [d.id, d.name]));
  const memberDeptRows = deptsRes.data || [];

  const systemRole: SystemRole =
    member.system_role === "admin"
      ? "admin"
      : member.system_role === "leader" || member.is_leader
      ? "leader"
      : "member";

  const isGeneralAdmin = systemRole === "admin";

  let ledDeptIds: string[] = [];
  let ledDeptNames: string[] = [];

  if (isGeneralAdmin) {
    ledDeptIds = allDepts.map((d: { id: string }) => d.id);
    ledDeptNames = allDepts.map((d: { name: string }) => d.name);
  } else {
    const ledDepts = memberDeptRows.filter(
      (md: { is_department_leader: boolean }) => md.is_department_leader
    );
    ledDeptIds = ledDepts.map((d: { department_id: string }) => d.department_id);
    ledDeptNames = ledDeptIds.map((id) => deptMap.get(id) || id);
  }

  let rolesData: SessionUser["roles"] = [];
  const roleIds = (rolesRes.data || []).map((r: { role_id: string }) => r.role_id);
  if (roleIds.length > 0) {
    const { data: rolesInfo } = await admin
      .from("roles")
      .select("id, name, department_id")
      .in("id", roleIds);

    rolesData = (rolesInfo || []).map(
      (r: { id: string; name: string; department_id: string }) => ({
        id: r.id,
        name: r.name,
        department_id: r.department_id,
        department_name: deptMap.get(r.department_id) || "",
      })
    );
  }

  const dependentIdSet = new Set<string>();
  (guardiansRes.data || []).forEach((g: { child_id: string }) => dependentIdSet.add(g.child_id));
  (legacyChildrenRes.data || []).forEach((c: { id: string }) => dependentIdSet.add(c.id));

  const isLeader = isGeneralAdmin || systemRole === "leader" || ledDeptIds.length > 0;

  return {
    id: member.id,
    auth_user_id: authUser.id,
    name: member.name,
    email: member.email || normalizedEmail,
    phone: member.phone || "",
    system_role: isGeneralAdmin ? "admin" : isLeader ? "leader" : "member",
    is_leader: isLeader,
    is_general_admin: isGeneralAdmin,
    led_department_ids: ledDeptIds,
    led_department_names: ledDeptNames,
    is_author: Boolean((schedCountRes.count || 0) > 0),
    authored_schedules_count: Number(schedCountRes.count || 0),
    roles: rolesData,
    dependent_ids: Array.from(dependentIdSet),
  };
}

/**
 * Obtém o usuário autenticado validado diretamente no Supabase Auth via cookie HttpOnly.
 */
export async function getCurrentSessionUser(): Promise<SessionUser | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return resolveOrCreateMemberForAuthUser(user);
}

export async function requireAuthenticatedUser(): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  const user = await getCurrentSessionUser();
  if (!user) {
    return {
      response: NextResponse.json(
        { success: false, error: "Autenticação obrigatória. Faça login para continuar." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireAdminUser(): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  const auth = await requireAuthenticatedUser();
  if (auth.response) return auth;

  if (!auth.user.is_general_admin) {
    return {
      response: NextResponse.json(
        {
          success: false,
          error: "Acesso restrito: somente o Administrador Geral pode executar esta ação.",
        },
        { status: 403 }
      ),
    };
  }
  return { user: auth.user };
}

export async function requireLeaderUser(departmentId?: string): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  const auth = await requireAuthenticatedUser();
  if (auth.response) return auth;

  if (auth.user.is_general_admin) {
    return { user: auth.user };
  }

  if (departmentId) {
    if (!auth.user.led_department_ids.includes(departmentId)) {
      return {
        response: NextResponse.json(
          {
            success: false,
            error:
              "Acesso restrito: somente o líder designado deste departamento ou um Administrador pode realizar esta operação.",
          },
          { status: 403 }
        ),
      };
    }
    return { user: auth.user };
  }

  if (!auth.user.is_leader) {
    return {
      response: NextResponse.json(
        {
          success: false,
          error: "Acesso restrito: somente líderes ou administradores podem realizar esta operação.",
        },
        { status: 403 }
      ),
    };
  }

  return { user: auth.user };
}
