import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getCurrentSessionUser, requireLeaderUser } from "@/lib/auth";
import { sanitizeScheduleTitle } from "@/lib/dateUtils";

function generateId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

export async function GET(request: Request) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const department_id = searchParams.get("department_id");
    const month_year = searchParams.get("month_year");
    const requestedStatus = searchParams.get("status");

    const sessionUser = await getCurrentSessionUser();

    let q = supabase
      .from("schedules")
      .select("*, departments(name, color, icon), schedule_items(id, member_id)");

    if (department_id) q = q.eq("department_id", department_id);
    if (month_year) q = q.eq("month_year", month_year);

    // Visitantes ou membros comuns só podem visualizar escalas publicadas
    if (!sessionUser || !sessionUser.is_leader) {
      q = q.eq("status", "published");
    } else if (requestedStatus) {
      q = q.eq("status", requestedStatus);
    }

    const { data, error } = await q
      .order("month_year", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) throw error;

    const schedules = (data || []).map((s: any) => {
      const items = s.schedule_items || [];
      const total_items = items.length;
      const distinctMembers = new Set(items.map((i: any) => i.member_id).filter(Boolean));
      const vacant_items_count = items.filter((i: any) => !i.member_id).length;

      return {
        ...s,
        title: sanitizeScheduleTitle(s.title, s.month_year),
        department_name: s.departments?.name || "",
        department_color: s.departments?.color || "#002F6C",
        department_icon: s.departments?.icon || "Calendar",
        total_items,
        total_members_scheduled: distinctMembers.size,
        vacant_items_count,
        schedule_items: undefined,
      };
    });

    return NextResponse.json({ success: true, data: schedules });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao carregar escalas.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { department_id, title, month_year, author_name, notes, status, items } = body;

    if (!department_id || !title || !month_year) {
      return NextResponse.json(
        {
          success: false,
          error: "Preencha os campos obrigatórios: departamento, título e mês/ano.",
        },
        { status: 400 }
      );
    }

    // Valida sessão e liderança do departamento no banco
    const auth = await requireLeaderUser(String(department_id));
    if (auth.response) return auth.response;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const effectiveAuthorName = String(author_name || auth.user.name || "").trim();

    const validItems = Array.isArray(items)
      ? items.filter((it: any) => it.date && it.role_id && it.member_id)
      : [];

    // 1. Validação de duplicidade interna na mesma data
    const internalDatesMap = new Map<string, Set<string>>();
    for (const it of validItems) {
      if (!internalDatesMap.has(it.date)) internalDatesMap.set(it.date, new Set());
      if (internalDatesMap.get(it.date)!.has(it.member_id)) {
        return NextResponse.json(
          {
            success: false,
            error: `Não é permitido criar duplicidade na escala. O mesmo membro foi alocado mais de uma vez na data ${it.date}.`,
          },
          { status: 400 }
        );
      }
      internalDatesMap.get(it.date)!.add(it.member_id);
    }

    // 2. Validação de conflito cruzado entre departamentos
    if (validItems.length > 0) {
      const memberIds = [...new Set(validItems.map((it: any) => it.member_id))];
      const dates = [...new Set(validItems.map((it: any) => it.date))];

      const { data: existingAllocations, error: confErr } = await supabase
        .from("schedule_items")
        .select("id, date, member_id, schedules(id, title, departments(name)), roles(name), members(name)")
        .in("member_id", memberIds)
        .in("date", dates);

      if (!confErr && existingAllocations && existingAllocations.length > 0) {
        for (const it of validItems) {
          const conflict = existingAllocations.find(
            (ex: any) => ex.date === it.date && ex.member_id === it.member_id
          );
          if (conflict) {
            const mName = (conflict as any).members?.name || "Este membro";
            const dName = (conflict as any).schedules?.departments?.name || "outro departamento";
            return NextResponse.json(
              {
                success: false,
                error: `Conflito de escala: O membro "${mName}" já está escalado(a) no departamento "${dName}" no dia ${it.date}. Não é permitida duplicidade de membro no mesmo dia.`,
              },
              { status: 400 }
            );
          }
        }
      }
    }

    const scheduleId = generateId("sch");
    const safeStatus = ["draft", "published", "archived"].includes(status) ? status : "published";

    const { error: sErr } = await supabase.from("schedules").insert({
      id: scheduleId,
      department_id,
      title: String(title).trim(),
      month_year: String(month_year).trim(),
      author_name: effectiveAuthorName,
      status: safeStatus,
      notes: String(notes || ""),
    });
    if (sErr) throw sErr;

    if (validItems.length > 0) {
      const scheduleItemsToInsert = validItems.map((it: any) => ({
        id: generateId("item"),
        schedule_id: scheduleId,
        date: it.date,
        service_type: it.service_type || "Culto de Sábado",
        role_id: it.role_id,
        member_id: it.member_id,
        notes: it.notes || "",
      }));

      const { error: itemsErr } = await supabase
        .from("schedule_items")
        .insert(scheduleItemsToInsert);
      if (itemsErr) throw itemsErr;
    }

    return NextResponse.json({
      success: true,
      data: { id: scheduleId, message: "Escala criada com sucesso!" },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao criar escala.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
