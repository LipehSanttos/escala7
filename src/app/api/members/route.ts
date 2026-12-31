import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireAuthenticatedUser, requireLeaderUser } from "@/lib/auth";

interface GuardianInput {
  guardian_id: string;
  relationship?: string;
  is_primary?: boolean;
}

function generateId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

function normalizeGuardiansInput(
  guardian_ids: unknown,
  parent_id: unknown
): GuardianInput[] {
  const result: GuardianInput[] = [];
  const seen = new Set<string>();

  if (Array.isArray(guardian_ids)) {
    for (const entry of guardian_ids) {
      if (typeof entry === "string" && entry.trim() && !seen.has(entry.trim())) {
        seen.add(entry.trim());
        result.push({
          guardian_id: entry.trim(),
          relationship: "Responsável",
          is_primary: result.length === 0,
        });
      } else if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        const gId = String(obj.guardian_id || "").trim();
        if (gId && !seen.has(gId)) {
          seen.add(gId);
          result.push({
            guardian_id: gId,
            relationship: String(obj.relationship || "Responsável").trim() || "Responsável",
            is_primary: Boolean(obj.is_primary),
          });
        }
      }
    }
  }

  const fallbackParent = typeof parent_id === "string" ? parent_id.trim() : "";
  if (fallbackParent && !seen.has(fallbackParent)) {
    seen.add(fallbackParent);
    result.unshift({
      guardian_id: fallbackParent,
      relationship: "Responsável",
      is_primary: true,
    });
  }

  if (result.length > 0 && !result.some((g) => g.is_primary)) {
    result[0].is_primary = true;
  }

  return result;
}

export async function GET() {
  try {
    // Exige sessão autenticada — visitantes nunca podem consultar lista de membros/contatos
    const auth = await requireAuthenticatedUser();
    if (auth.response) return auth.response;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const [membersRes, rolesRes, deptsRes, guardiansRes] = await Promise.all([
      supabase.from("members").select("*").order("name", { ascending: true }),
      supabase
        .from("member_roles")
        .select("member_id, role_id, roles(id, name, department_id, departments(name, color))"),
      supabase
        .from("member_departments")
        .select("member_id, department_id, is_department_leader, departments(name, color)"),
      supabase.from("member_guardians").select("child_id, guardian_id, relationship, is_primary"),
    ]);

    if (membersRes.error) throw membersRes.error;

    const allMembers = membersRes.data || [];
    const memberMap = new Map(allMembers.map((m: any) => [m.id, m]));
    const allGuardianLinks = guardiansRes.error ? [] : guardiansRes.data || [];

    const formatted = allMembers.map((m: any) => {
      // Remove quaisquer colunas legadas sensíveis caso ainda existam antes da migração
      const { password, password_hash, ...safeMember } = m;

      // Responsáveis (múltiplos via member_guardians + fallback parent_id)
      const guardianLinks = allGuardianLinks.filter((g: any) => g.child_id === m.id);
      const guardians: {
        guardian_id: string;
        name: string;
        phone: string;
        relationship: string;
        is_primary: boolean;
      }[] = [];

      const seenGuardianIds = new Set<string>();
      for (const gl of guardianLinks) {
        const gMember = memberMap.get(gl.guardian_id);
        if (gMember && !seenGuardianIds.has(gl.guardian_id)) {
          seenGuardianIds.add(gl.guardian_id);
          guardians.push({
            guardian_id: gl.guardian_id,
            name: gMember.name || "",
            phone: gMember.phone || "",
            relationship: gl.relationship || "Responsável",
            is_primary: Boolean(gl.is_primary),
          });
        }
      }

      if (m.parent_id && !seenGuardianIds.has(m.parent_id)) {
        const parent = memberMap.get(m.parent_id);
        if (parent) {
          guardians.unshift({
            guardian_id: parent.id,
            name: parent.name || "",
            phone: parent.phone || "",
            relationship: "Responsável",
            is_primary: guardians.length === 0,
          });
        }
      }

      const primaryGuardian = guardians.find((g) => g.is_primary) || guardians[0] || null;

      // Dependentes vinculados a este adulto
      const childIdSet = new Set<string>();
      allGuardianLinks
        .filter((g: any) => g.guardian_id === m.id)
        .forEach((g: any) => childIdSet.add(g.child_id));
      allMembers
        .filter((c: any) => c.parent_id === m.id)
        .forEach((c: any) => childIdSet.add(c.id));

      const children = Array.from(childIdSet)
        .map((cId) => memberMap.get(cId))
        .filter(Boolean)
        .map((c: any) => ({ id: c.id, name: c.name }));

      const mRoles = (rolesRes.data || [])
        .filter((r: any) => r.member_id === m.id)
        .map((r: any) => ({
          role_id: r.role_id,
          role_name: r.roles?.name || "",
          department_id: r.roles?.department_id || "",
          department_name: r.roles?.departments?.name || "",
          department_color: r.roles?.departments?.color || "#002F6C",
        }));

      const mDepts = (deptsRes.data || [])
        .filter((d: any) => d.member_id === m.id)
        .map((d: any) => ({
          department_id: d.department_id,
          is_department_leader: Boolean(d.is_department_leader),
          department_name: d.departments?.name || "",
          department_color: d.departments?.color || "#002F6C",
        }));

      return {
        ...safeMember,
        system_role: m.system_role || (m.is_leader ? "leader" : "member"),
        is_active: Boolean(m.is_active),
        is_leader: Boolean(m.is_leader || m.system_role === "admin" || m.system_role === "leader"),
        is_child: Boolean(m.is_child),
        parent_id: primaryGuardian?.guardian_id || m.parent_id || null,
        parent_name: primaryGuardian?.name || "",
        parent_phone: primaryGuardian?.phone || "",
        guardians,
        leader_status: m.leader_status || (m.is_leader ? "approved" : "none"),
        leader_nominated_by: m.leader_nominated_by || "",
        roles: mRoles,
        departments: mDepts,
        children,
      };
    });

    return NextResponse.json(
      { success: true, data: formatted },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao listar membros.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireLeaderUser();
    if (auth.response) return auth.response;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const {
      name,
      phone,
      email,
      is_active,
      is_leader,
      is_child,
      parent_id,
      guardian_ids,
      role_ids,
      department_ids,
      leader_department_ids,
    } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ success: false, error: "Nome do membro é obrigatório." }, { status: 400 });
    }

    const isChild = Boolean(is_child);
    let cleanPhone = String(phone || "").replace(/\D/g, "");
    const cleanEmail = String(email || "").trim().toLowerCase();
    let effectiveParentId: string | null = null;
    let normalizedGuardians: GuardianInput[] = [];

    if (isChild) {
      normalizedGuardians = normalizeGuardiansInput(guardian_ids, parent_id);
      if (normalizedGuardians.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "Para cadastrar um menor de idade, selecione ao menos um responsável cadastrado.",
          },
          { status: 400 }
        );
      }

      const gIds = normalizedGuardians.map((g) => g.guardian_id);
      const { data: guardianRows } = await supabase
        .from("members")
        .select("id, name, phone, is_child")
        .in("id", gIds);

      if (!guardianRows || guardianRows.length !== gIds.length) {
        return NextResponse.json(
          { success: false, error: "Um ou mais responsáveis selecionados não foram encontrados." },
          { status: 404 }
        );
      }

      const childGuardian = guardianRows.find((g: any) => g.is_child);
      if (childGuardian) {
        return NextResponse.json(
          {
            success: false,
            error: `O membro "${childGuardian.name}" é menor de idade e não pode ser definido como responsável.`,
          },
          { status: 400 }
        );
      }

      const primarySpec = normalizedGuardians.find((g) => g.is_primary) || normalizedGuardians[0];
      const primaryMember = guardianRows.find((g: any) => g.id === primarySpec.guardian_id);
      cleanPhone = primaryMember?.phone || "";
      effectiveParentId = primarySpec.guardian_id;
    } else {
      if (!cleanPhone || cleanPhone.length < 10) {
        return NextResponse.json(
          { success: false, error: "Informe um número de WhatsApp válido com DDD." },
          { status: 400 }
        );
      }

      const { data: existingAdults } = await supabase
        .from("members")
        .select("id, name")
        .eq("phone", cleanPhone)
        .or("is_child.eq.false,is_child.is.null")
        .limit(1);

      if (existingAdults && existingAdults.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Já existe um membro titular cadastrado com este WhatsApp (${existingAdults[0].name}). Para cadastrar um menor de idade, ative a opção de menor/dependente.`,
          },
          { status: 400 }
        );
      }

      if (cleanEmail) {
        const { data: existingEmail } = await supabase
          .from("members")
          .select("id, name")
          .ilike("email", cleanEmail)
          .limit(1);

        if (existingEmail && existingEmail.length > 0) {
          return NextResponse.json(
            {
              success: false,
              error: `Já existe um membro cadastrado com o e-mail ${cleanEmail} (${existingEmail[0].name}).`,
            },
            { status: 400 }
          );
        }
      }
    }

    const id = generateId("m");

    let effectiveIsLeader = false;
    let effectiveSystemRole: "member" | "leader" = "member";
    let leaderStatus: "none" | "pending" | "approved" = "none";
    let leaderNominatedBy = "";

    const hasLeaderDepts = Array.isArray(leader_department_ids) && leader_department_ids.length > 0;

    if (!isChild && (is_leader || hasLeaderDepts)) {
      if (auth.user.is_general_admin) {
        effectiveIsLeader = true;
        effectiveSystemRole = "leader";
        leaderStatus = "approved";
      } else {
        effectiveIsLeader = false;
        effectiveSystemRole = "member";
        leaderStatus = "pending";
        leaderNominatedBy = auth.user.name;
      }
    }

    const { error: insertErr } = await supabase.from("members").insert({
      id,
      name: String(name).trim(),
      phone: cleanPhone,
      email: isChild ? "" : cleanEmail,
      is_active: is_active !== undefined ? Boolean(is_active) : true,
      system_role: effectiveSystemRole,
      is_leader: effectiveIsLeader,
      leader_status: leaderStatus,
      leader_nominated_by: leaderNominatedBy,
      is_child: isChild,
      parent_id: effectiveParentId,
    });

    if (insertErr) throw insertErr;

    if (isChild && normalizedGuardians.length > 0) {
      const guardianInserts = normalizedGuardians.map((g) => ({
        child_id: id,
        guardian_id: g.guardian_id,
        relationship: g.relationship || "Responsável",
        is_primary: Boolean(g.is_primary),
      }));
      await supabase.from("member_guardians").insert(guardianInserts);
    }

    if (Array.isArray(role_ids) && role_ids.length > 0) {
      const roleInserts = role_ids.map((rId: string) => ({ member_id: id, role_id: rId }));
      await supabase.from("member_roles").insert(roleInserts);
    }

    if (Array.isArray(department_ids) && department_ids.length > 0) {
      const deptInserts = department_ids.map((dId: string) => {
        const isDeptLeader =
          !isChild &&
          auth.user.is_general_admin &&
          ((Array.isArray(leader_department_ids) && leader_department_ids.includes(dId)) ||
            (effectiveIsLeader && (!leader_department_ids || leader_department_ids.length === 0)));
        return {
          member_id: id,
          department_id: dId,
          is_department_leader: Boolean(isDeptLeader),
        };
      });
      await supabase.from("member_departments").insert(deptInserts);
    }

    const message = isChild
      ? "Menor cadastrado com sucesso e vinculado ao(s) responsável(eis)!"
      : leaderStatus === "pending"
      ? "Membro cadastrado com sucesso! A indicação para líder aguarda aprovação do Administrador."
      : "Membro cadastrado com sucesso!";

    return NextResponse.json({
      success: true,
      message,
      data: {
        id,
        name: String(name).trim(),
        phone: cleanPhone,
        email: isChild ? "" : cleanEmail,
        is_child: isChild,
        parent_id: effectiveParentId,
        leader_status: leaderStatus,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao cadastrar membro.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireLeaderUser();
    if (auth.response) return auth.response;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const {
      id,
      name,
      phone,
      email,
      is_active,
      is_leader,
      is_child,
      parent_id,
      guardian_ids,
      role_ids,
      department_ids,
      leader_department_ids,
      action,
    } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: "ID do membro é obrigatório." }, { status: 400 });
    }

    // Ações administrativas de privilégio — EXCLUSIVAS do Administrador Geral (corrige escalada de privilégio)
    const adminOnlyActions = [
      "set_leader",
      "demote_leader",
      "toggle_dept_leader",
      "approve_leader",
      "reject_leader",
      "set_system_role",
    ];

    if (action && adminOnlyActions.includes(action)) {
      if (!auth.user.is_general_admin) {
        return NextResponse.json(
          {
            success: false,
            error: "Acesso restrito: somente o Administrador Geral pode alterar privilégios ou aprovar lideranças.",
          },
          { status: 403 }
        );
      }

      if (action === "set_system_role") {
        const nextRole = body.system_role;
        if (!["member", "leader", "admin"].includes(nextRole)) {
          return NextResponse.json({ success: false, error: "Papel inválido." }, { status: 400 });
        }
        if (id === auth.user.id && nextRole !== "admin") {
          return NextResponse.json(
            { success: false, error: "Você não pode remover seu próprio privilégio de Administrador." },
            { status: 400 }
          );
        }
        await supabase
          .from("members")
          .update({
            system_role: nextRole,
            is_leader: nextRole === "leader" || nextRole === "admin",
            leader_status: nextRole === "member" ? "none" : "approved",
            updated_at: new Date().toISOString(),
          })
          .eq("id", id);

        if (nextRole === "member") {
          await supabase.from("member_departments").update({ is_department_leader: false }).eq("member_id", id);
        }
        return NextResponse.json({ success: true, message: "Privilégio atualizado com sucesso!" });
      }

      if (action === "set_leader") {
        const targetDeptId = body.department_id;
        const targetLeaderDeptIds = body.leader_department_ids;

        const { data: targetMember } = await supabase
          .from("members")
          .select("system_role, is_child")
          .eq("id", id)
          .maybeSingle();

        if (!targetMember) {
          return NextResponse.json({ success: false, error: "Membro não encontrado." }, { status: 404 });
        }
        if (targetMember.is_child) {
          return NextResponse.json(
            { success: false, error: "Menores de idade não podem assumir liderança de departamento." },
            { status: 400 }
          );
        }

        const nextRole = targetMember.system_role === "admin" ? "admin" : "leader";
        await supabase
          .from("members")
          .update({
            system_role: nextRole,
            is_leader: true,
            leader_status: "approved",
            updated_at: new Date().toISOString(),
          })
          .eq("id", id);

        if (Array.isArray(targetLeaderDeptIds) && targetLeaderDeptIds.length > 0) {
          for (const dId of targetLeaderDeptIds) {
            await supabase.from("member_departments").upsert({
              member_id: id,
              department_id: dId,
              is_department_leader: true,
            });
          }
        } else if (targetDeptId) {
          await supabase.from("member_departments").upsert({
            member_id: id,
            department_id: targetDeptId,
            is_department_leader: true,
          });
        } else {
          await supabase.from("member_departments").update({ is_department_leader: true }).eq("member_id", id);
        }
        return NextResponse.json({ success: true, message: "Membro definido como líder com sucesso!" });
      }

      if (action === "demote_leader") {
        if (id === auth.user.id) {
          return NextResponse.json(
            { success: false, error: "Você não pode rebaixar seu próprio usuário." },
            { status: 400 }
          );
        }
        await supabase
          .from("members")
          .update({
            system_role: "member",
            is_leader: false,
            leader_status: "none",
            leader_nominated_by: "",
            updated_at: new Date().toISOString(),
          })
          .eq("id", id);

        await supabase.from("member_departments").update({ is_department_leader: false }).eq("member_id", id);
        return NextResponse.json({ success: true, message: "Perfil do membro alterado para voluntário." });
      }

      if (action === "toggle_dept_leader") {
        const targetDeptId = body.department_id;
        if (!targetDeptId) {
          return NextResponse.json({ success: false, error: "Departamento não informado." }, { status: 400 });
        }

        const { data: targetMember } = await supabase
          .from("members")
          .select("system_role, is_child")
          .eq("id", id)
          .maybeSingle();

        if (!targetMember) {
          return NextResponse.json({ success: false, error: "Membro não encontrado." }, { status: 404 });
        }
        if (targetMember.is_child) {
          return NextResponse.json(
            { success: false, error: "Menores de idade não podem liderar departamentos." },
            { status: 400 }
          );
        }

        const { data: currentRel } = await supabase
          .from("member_departments")
          .select("is_department_leader")
          .eq("member_id", id)
          .eq("department_id", targetDeptId)
          .maybeSingle();

        const willBeLeader = !(currentRel && currentRel.is_department_leader);

        await supabase.from("member_departments").upsert({
          member_id: id,
          department_id: targetDeptId,
          is_department_leader: willBeLeader,
        });

        const { data: leaderDepts } = await supabase
          .from("member_departments")
          .select("department_id")
          .eq("member_id", id)
          .eq("is_department_leader", true);

        const keepAdmin = targetMember.system_role === "admin";
        if ((leaderDepts && leaderDepts.length > 0) || keepAdmin) {
          await supabase
            .from("members")
            .update({
              system_role: keepAdmin ? "admin" : "leader",
              is_leader: true,
              leader_status: "approved",
              updated_at: new Date().toISOString(),
            })
            .eq("id", id);
        } else {
          await supabase
            .from("members")
            .update({
              system_role: "member",
              is_leader: false,
              leader_status: "none",
              updated_at: new Date().toISOString(),
            })
            .eq("id", id);
        }

        return NextResponse.json({
          success: true,
          message: willBeLeader
            ? "Membro definido como líder do departamento!"
            : "Liderança do departamento removida.",
          is_dept_leader: willBeLeader,
        });
      }

      if (action === "approve_leader") {
        const { data: targetMember } = await supabase
          .from("members")
          .select("system_role")
          .eq("id", id)
          .maybeSingle();
        const nextRole = targetMember?.system_role === "admin" ? "admin" : "leader";

        await supabase
          .from("members")
          .update({
            system_role: nextRole,
            is_leader: true,
            leader_status: "approved",
            updated_at: new Date().toISOString(),
          })
          .eq("id", id);
        await supabase.from("member_departments").update({ is_department_leader: true }).eq("member_id", id);

        return NextResponse.json({
          success: true,
          message: "Indicação de líder aprovada com sucesso! O membro agora é líder oficial.",
        });
      }

      if (action === "reject_leader") {
        await supabase
          .from("members")
          .update({
            system_role: "member",
            is_leader: false,
            leader_status: "none",
            leader_nominated_by: "",
            updated_at: new Date().toISOString(),
          })
          .eq("id", id);
        return NextResponse.json({ success: true, message: "Indicação de líder recusada." });
      }
    }

    // Edição geral de dados do membro
    const { data: currentMember } = await supabase.from("members").select("*").eq("id", id).maybeSingle();
    if (!currentMember) {
      return NextResponse.json({ success: false, error: "Membro não encontrado." }, { status: 404 });
    }

    // Líderes não-admin não podem editar o registro de um Administrador Geral
    if (currentMember.system_role === "admin" && !auth.user.is_general_admin) {
      return NextResponse.json(
        { success: false, error: "Somente um Administrador Geral pode editar este cadastro." },
        { status: 403 }
      );
    }

    const isChild = is_child !== undefined ? Boolean(is_child) : Boolean(currentMember.is_child);
    let cleanPhone = String(phone !== undefined ? phone : currentMember.phone || "").replace(/\D/g, "");
    const cleanEmail =
      email !== undefined
        ? String(email).trim().toLowerCase()
        : String(currentMember.email || "").trim().toLowerCase();
    let effectiveParentId: string | null = currentMember.parent_id;
    let normalizedGuardians: GuardianInput[] = [];

    if (isChild) {
      normalizedGuardians = normalizeGuardiansInput(guardian_ids, parent_id || currentMember.parent_id);
      if (normalizedGuardians.length === 0) {
        return NextResponse.json(
          { success: false, error: "Selecione ao menos um responsável cadastrado para este menor." },
          { status: 400 }
        );
      }

      const gIds = normalizedGuardians.map((g) => g.guardian_id).filter((gId) => gId !== id);
      if (gIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "O menor não pode ser responsável por si mesmo." },
          { status: 400 }
        );
      }

      const { data: guardianRows } = await supabase
        .from("members")
        .select("id, name, phone, is_child")
        .in("id", gIds);

      if (!guardianRows || guardianRows.length !== gIds.length) {
        return NextResponse.json(
          { success: false, error: "Um ou mais responsáveis selecionados não foram encontrados." },
          { status: 404 }
        );
      }

      const childGuardian = guardianRows.find((g: any) => g.is_child);
      if (childGuardian) {
        return NextResponse.json(
          {
            success: false,
            error: `O membro "${childGuardian.name}" é menor de idade e não pode ser responsável.`,
          },
          { status: 400 }
        );
      }

      const primarySpec = normalizedGuardians.find((g) => g.is_primary) || normalizedGuardians[0];
      const primaryMember = guardianRows.find((g: any) => g.id === primarySpec.guardian_id);
      cleanPhone = primaryMember?.phone || "";
      effectiveParentId = primarySpec.guardian_id;
    } else {
      effectiveParentId = null;
      if (cleanPhone) {
        const { data: existingAdults } = await supabase
          .from("members")
          .select("id, name")
          .eq("phone", cleanPhone)
          .neq("id", id)
          .or("is_child.eq.false,is_child.is.null")
          .limit(1);

        if (existingAdults && existingAdults.length > 0) {
          return NextResponse.json(
            {
              success: false,
              error: `Já existe outro membro titular cadastrado com este WhatsApp (${existingAdults[0].name}).`,
            },
            { status: 400 }
          );
        }
      }

      if (cleanEmail) {
        const { data: existingEmail } = await supabase
          .from("members")
          .select("id, name")
          .ilike("email", cleanEmail)
          .neq("id", id)
          .limit(1);

        if (existingEmail && existingEmail.length > 0) {
          return NextResponse.json(
            {
              success: false,
              error: `Já existe outro membro cadastrado com o e-mail ${cleanEmail} (${existingEmail[0].name}).`,
            },
            { status: 400 }
          );
        }
      }
    }

    let effectiveIsLeader = Boolean(currentMember.is_leader);
    let effectiveSystemRole: string = currentMember.system_role || "member";
    let leaderStatus = currentMember.leader_status || "none";
    let leaderNominatedBy = currentMember.leader_nominated_by || "";
    const hasLeaderDepts = Array.isArray(leader_department_ids) && leader_department_ids.length > 0;

    if (isChild) {
      effectiveIsLeader = false;
      effectiveSystemRole = "member";
      leaderStatus = "none";
      leaderNominatedBy = "";
    } else if (is_leader !== undefined || hasLeaderDepts) {
      if (is_leader || hasLeaderDepts) {
        if (auth.user.is_general_admin) {
          effectiveIsLeader = true;
          effectiveSystemRole = effectiveSystemRole === "admin" ? "admin" : "leader";
          leaderStatus = "approved";
        } else if (currentMember.is_leader && currentMember.leader_status === "approved") {
          effectiveIsLeader = true;
          leaderStatus = "approved";
        } else {
          effectiveIsLeader = false;
          leaderStatus = "pending";
          leaderNominatedBy = auth.user.name;
        }
      } else if (auth.user.is_general_admin) {
        effectiveIsLeader = false;
        effectiveSystemRole = effectiveSystemRole === "admin" ? "admin" : "member";
        leaderStatus = "none";
        leaderNominatedBy = "";
      }
    }

    const { error: updErr } = await supabase
      .from("members")
      .update({
        name: name !== undefined ? String(name).trim() : currentMember.name,
        phone: cleanPhone,
        email: isChild ? "" : cleanEmail,
        is_active: is_active !== undefined ? Boolean(is_active) : currentMember.is_active,
        system_role: effectiveSystemRole,
        is_leader: effectiveIsLeader,
        leader_status: leaderStatus,
        leader_nominated_by: leaderNominatedBy,
        is_child: isChild,
        parent_id: effectiveParentId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (updErr) throw updErr;

    // Sincronizar tabela member_guardians
    await supabase.from("member_guardians").delete().eq("child_id", id);
    if (isChild && normalizedGuardians.length > 0) {
      const guardianInserts = normalizedGuardians
        .filter((g) => g.guardian_id !== id)
        .map((g) => ({
          child_id: id,
          guardian_id: g.guardian_id,
          relationship: g.relationship || "Responsável",
          is_primary: Boolean(g.is_primary),
        }));
      if (guardianInserts.length > 0) {
        await supabase.from("member_guardians").insert(guardianInserts);
      }
    }

    // Se adulto atualizou telefone, sincroniza menores cujo responsável principal é ele
    if (!isChild && cleanPhone) {
      await supabase
        .from("members")
        .update({ phone: cleanPhone, updated_at: new Date().toISOString() })
        .eq("parent_id", id)
        .eq("is_child", true);
    }

    if (Array.isArray(role_ids)) {
      await supabase.from("member_roles").delete().eq("member_id", id);
      if (role_ids.length > 0) {
        const rolePayload = role_ids.map((rId: string) => ({ member_id: id, role_id: rId }));
        await supabase.from("member_roles").insert(rolePayload);
      }
    }

    if (Array.isArray(department_ids)) {
      // Preserva flags de is_department_leader existentes quando quem edita não é admin
      const { data: existingDeptRows } = await supabase
        .from("member_departments")
        .select("department_id, is_department_leader")
        .eq("member_id", id);
      const existingLeaderMap = new Map(
        (existingDeptRows || []).map((r: any) => [r.department_id, Boolean(r.is_department_leader)])
      );

      await supabase.from("member_departments").delete().eq("member_id", id);
      if (department_ids.length > 0) {
        const deptPayload = department_ids.map((dId: string) => {
          const isDeptLeader = isChild
            ? false
            : auth.user.is_general_admin
            ? (Array.isArray(leader_department_ids) && leader_department_ids.includes(dId)) ||
              (effectiveIsLeader && (!leader_department_ids || leader_department_ids.length === 0))
            : Boolean(existingLeaderMap.get(dId));

          return {
            member_id: id,
            department_id: dId,
            is_department_leader: Boolean(isDeptLeader),
          };
        });
        await supabase.from("member_departments").insert(deptPayload);
      }
    }

    const message =
      leaderStatus === "pending"
        ? "Membro atualizado. A indicação para líder foi registrada e aguarda aprovação do Administrador."
        : "Membro atualizado com sucesso";

    return NextResponse.json({ success: true, message });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao atualizar membro.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireLeaderUser();
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "ID não fornecido" }, { status: 400 });
    }

    if (id === auth.user.id) {
      return NextResponse.json(
        { success: false, error: "Você não pode excluir o próprio cadastro." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { data: target } = await supabase
      .from("members")
      .select("id, system_role")
      .eq("id", id)
      .maybeSingle();

    if (!target) {
      return NextResponse.json({ success: false, error: "Membro não encontrado." }, { status: 404 });
    }

    if (target.system_role === "admin" && !auth.user.is_general_admin) {
      return NextResponse.json(
        { success: false, error: "Somente um Administrador Geral pode remover outro Administrador." },
        { status: 403 }
      );
    }

    const { error: delErr } = await supabase.from("members").delete().eq("id", id);
    if (delErr) throw delErr;

    return NextResponse.json({ success: true, message: "Membro removido com sucesso" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao remover membro.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
