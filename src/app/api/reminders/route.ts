import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireLeaderUser } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    // Somente líderes ou administradores podem consultar lembretes com telefones de voluntários
    const auth = await requireLeaderUser();
    if (auth.response) return auth.response;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date"); // YYYY-MM-DD

    let q = supabase
      .from("schedule_items")
      .select(
        `
        id,
        date,
        service_type,
        roles(name),
        schedules!inner(id, title, department_id, departments(id, name, color)),
        members!inner(id, name, phone)
      `
      )
      .order("date", { ascending: true });

    if (date) {
      q = q.eq("date", date);
    }

    const { data, error } = await q;
    if (error) throw error;

    const rows = (data || [])
      .filter((row: any) => {
        if (auth.user.is_general_admin) return true;
        const deptId = row.schedules?.department_id;
        return Boolean(deptId && auth.user.led_department_ids.includes(deptId));
      })
      .map((row: any) => ({
        item_id: row.id,
        date: row.date,
        service_type: row.service_type,
        role_name: row.roles?.name || "",
        department_id: row.schedules?.departments?.id || row.schedules?.department_id || "",
        department_name: row.schedules?.departments?.name || "",
        department_color: row.schedules?.departments?.color || "#002F6C",
        schedule_id: row.schedules?.id || "",
        schedule_title: row.schedules?.title || "",
        member_id: row.members?.id || "",
        member_name: row.members?.name || "",
        member_phone: row.members?.phone || "",
      }))
      .sort((a: any, b: any) => {
        const dCmp = a.date.localeCompare(b.date);
        if (dCmp !== 0) return dCmp;
        const deptCmp = a.department_name.localeCompare(b.department_name);
        if (deptCmp !== 0) return deptCmp;
        return a.role_name.localeCompare(b.role_name);
      });

    return NextResponse.json(
      { success: true, data: rows },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao carregar lembretes.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}