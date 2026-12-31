import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getSupabase } from "@/lib/supabase";
import { requireAdminUser } from "@/lib/auth";

export async function GET() {
  try {
    const supabase = getSupabaseAdmin() || getSupabase();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const [{ data: depts, error: dErr }, { data: roles, error: rErr }] = await Promise.all([
      supabase.from("departments").select("*").order("name", { ascending: true }),
      supabase.from("roles").select("*").order("name", { ascending: true }),
    ]);

    if (dErr) throw dErr;
    if (rErr) throw rErr;

    const allRoles = roles || [];
    const deptsWithRoles = (depts || []).map((dept: any) => {
      let deptRoles = allRoles.filter((r: any) => r.department_id === dept.id);
      if (
        dept.id === "recepcao" ||
        dept.name?.toLowerCase() === "recepção" ||
        dept.name?.toLowerCase() === "recepcao"
      ) {
        const stdRole = deptRoles.find(
          (r: any) =>
            r.name?.toLowerCase() === "recepção" ||
            r.id === "role_recepcao" ||
            r.id === "recepcao_padrao"
        );
        if (stdRole) {
          deptRoles = [{ ...stdRole, name: "Recepção" }];
        } else if (deptRoles.length > 0) {
          deptRoles = [{ ...deptRoles[0], name: "Recepção" }];
        } else {
          deptRoles = [
            {
              id: "role_recepcao",
              department_id: dept.id,
              name: "Recepção",
              description: "Acolhimento e recepção aos membros e visitantes",
            },
          ];
        }
      }
      return {
        ...dept,
        roles: deptRoles,
      };
    });

    return NextResponse.json({ success: true, data: deptsWithRoles });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao carregar departamentos.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    // Somente Administrador Geral autenticado pode criar departamentos
    const auth = await requireAdminUser();
    if (auth.response) return auth.response;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    const color = String(body.color || "#002F6C").trim();
    const icon = String(body.icon || "Users").trim();

    if (!name) {
      return NextResponse.json(
        { success: false, error: "O nome do departamento é obrigatório." },
        { status: 400 }
      );
    }

    const id = name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 30);

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Nome de departamento inválido." },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from("departments")
      .select("id")
      .eq("id", id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { success: false, error: "Já existe um departamento com este nome/identificador." },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from("departments")
      .insert({
        id,
        name,
        description,
        color,
        icon,
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao criar departamento.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    // Somente Administrador Geral autenticado via sessão no banco pode excluir departamentos
    const auth = await requireAdminUser();
    if (auth.response) return auth.response;

    const url = new URL(request.url);
    let id = url.searchParams.get("id");

    if (!id) {
      try {
        const body = await request.json();
        if (body?.id) id = String(body.id);
      } catch {
        // body vazio
      }
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Identificador (ID) do departamento é obrigatório." },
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

    const { data: dept, error: findErr } = await supabase
      .from("departments")
      .select("id, name")
      .eq("id", id)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!dept) {
      return NextResponse.json(
        { success: false, error: "Departamento não encontrado." },
        { status: 404 }
      );
    }

    await supabase.from("member_departments").delete().eq("department_id", id);

    const { data: roles } = await supabase.from("roles").select("id").eq("department_id", id);
    if (roles && roles.length > 0) {
      const roleIds = roles.map((r: any) => r.id);
      await supabase.from("member_roles").delete().in("role_id", roleIds);
      await supabase.from("roles").delete().eq("department_id", id);
    }

    const { data: schs } = await supabase.from("schedules").select("id").eq("department_id", id);
    if (schs && schs.length > 0) {
      const schIds = schs.map((s: any) => s.id);
      const { data: items } = await supabase
        .from("schedule_items")
        .select("id")
        .in("schedule_id", schIds);
      if (items && items.length > 0) {
        const itemIds = items.map((i: any) => i.id);
        await supabase.from("schedule_requests").delete().in("schedule_item_id", itemIds);
        await supabase.from("schedule_items").delete().in("schedule_id", schIds);
      }
      await supabase.from("schedules").delete().eq("department_id", id);
    }

    const { error: delErr } = await supabase.from("departments").delete().eq("id", id);
    if (delErr) throw delErr;

    return NextResponse.json({
      success: true,
      message: `Departamento "${dept.name}" excluído com sucesso.`,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao excluir departamento.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
