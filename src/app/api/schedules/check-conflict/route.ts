import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireLeaderUser } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const auth = await requireLeaderUser();
    if (auth.response) return auth.response;

    const body = await request.json();
    const { member_id, date, exclude_item_id, exclude_schedule_id } = body;

    if (!member_id || !date) {
      return NextResponse.json(
        { success: false, error: "Parâmetros incompletos" },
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

    let q = supabase
      .from("schedule_items")
      .select(
        `
        id,
        date,
        service_type,
        schedule_id,
        roles(name),
        schedules(id, title, departments(name, color)),
        members(name)
      `
      )
      .eq("member_id", member_id)
      .eq("date", date);

    if (exclude_item_id) {
      q = q.neq("id", exclude_item_id);
    }
    if (exclude_schedule_id) {
      q = q.neq("schedule_id", exclude_schedule_id);
    }

    const { data, error } = await q;
    if (error) throw error;

    if (data && data.length > 0) {
      const formatted = data.map((item: any) => ({
        item_id: item.id,
        date: item.date,
        service_type: item.service_type,
        role_name: item.roles?.name || "",
        department_name: item.schedules?.departments?.name || "Outro departamento",
        department_color: item.schedules?.departments?.color || "#002F6C",
        schedule_title: item.schedules?.title || "",
        member_name: item.members?.name || "",
      }));

      return NextResponse.json({
        success: true,
        hasConflict: true,
        conflicts: formatted,
      });
    }

    return NextResponse.json({
      success: true,
      hasConflict: false,
      conflicts: [],
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao verificar conflitos.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
