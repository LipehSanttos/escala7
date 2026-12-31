import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

function getTodayBrazilDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Retorna a escala consolidada do dia (somente escalas publicadas).
 * Quando não houver culto no dia atual, retorna automaticamente o próximo dia de culto com escala.
 * Endpoint público para a Home — projeta estritamente nome e função (NUNCA telefone ou e-mail).
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    let requestedDate = searchParams.get("date") || "";

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const [{ data: allDepts }, { data: allItems, error: itemsErr }] = await Promise.all([
      supabase.from("departments").select("id, name, color, icon"),
      supabase
        .from("schedule_items")
        .select(
          `
          id,
          date,
          service_type,
          role_id,
          notes,
          roles(id, name, department_id),
          members(name),
          schedules!inner(id, status, department_id)
        `
        )
        .eq("schedules.status", "published")
        .order("date", { ascending: true }),
    ]);

    if (itemsErr) throw itemsErr;

    const deptMap = new Map<string, { id: string; name: string; color: string; icon: string }>(
      (allDepts || []).map((d: any) => [d.id, d])
    );

    const rawItems = allItems || [];
    const distinctDatesMap = new Map<string, { date: string; service_type: string; count: number }>();

    for (const item of rawItems) {
      if (!item.date) continue;
      const current = distinctDatesMap.get(item.date) || {
        date: item.date,
        service_type: item.service_type || "Culto",
        count: 0,
      };
      current.count += 1;
      distinctDatesMap.set(item.date, current);
    }

    const availableDates = Array.from(distinctDatesMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const todayStr = getTodayBrazilDate();
    const exactToday = availableDates.find((d) => d.date === todayStr);
    const nextUpcoming = availableDates.find((d) => d.date > todayStr);

    if (availableDates.length > 0) {
      const requestedExists = requestedDate
        ? availableDates.some((d) => d.date === requestedDate)
        : false;

      if (!requestedDate || !requestedExists) {
        // Prioridade: 1) Culto de hoje -> 2) Próximo dia de culto futuro -> 3) Culto mais recente
        requestedDate =
          exactToday?.date ||
          nextUpcoming?.date ||
          availableDates[availableDates.length - 1].date;
      }
    }

    const dayItems = rawItems.filter((i: any) => i.date === requestedDate);

    const deptsMap = new Map<
      string,
      {
        id: string;
        name: string;
        color: string;
        icon: string;
        items: { role_name: string; member_name: string; notes?: string }[];
      }
    >();

    let detectedServiceType = "";

    for (const it of dayItems) {
      if (!detectedServiceType && it.service_type) detectedServiceType = it.service_type;

      const role = (it as any).roles;
      const schedule = (it as any).schedules;
      const deptId = role?.department_id || schedule?.department_id || "diaconato";
      const deptInfo = deptMap.get(deptId);

      const deptName =
        deptInfo?.name ||
        (deptId === "sonoplastia"
          ? "Sonoplastia e Mídia"
          : deptId === "diaconato"
          ? "Diaconato"
          : deptId);
      const deptColor = deptInfo?.color || "#002F6C";
      const deptIcon = deptInfo?.icon || "Calendar";

      if (!deptsMap.has(deptId)) {
        deptsMap.set(deptId, {
          id: deptId,
          name: deptName,
          color: deptColor,
          icon: deptIcon,
          items: [],
        });
      }

      const member = (it as any).members;
      deptsMap.get(deptId)!.items.push({
        role_name: role?.name || "Função",
        member_name: member?.name || "A definir",
        notes: it.notes || "",
      });
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          date: requestedDate,
          today: todayStr,
          is_today: Boolean(requestedDate && requestedDate === todayStr),
          has_service_today: Boolean(exactToday),
          is_next_service: Boolean(
            !exactToday && requestedDate && requestedDate > todayStr
          ),
          service_type: detectedServiceType || "Culto",
          departments: Array.from(deptsMap.values()),
        },
        available_dates: availableDates,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao carregar escala do dia.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
