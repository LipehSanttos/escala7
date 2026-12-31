import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireAdminUser, requireAuthenticatedUser, requireLeaderUser } from "@/lib/auth";
import { sanitizeScheduleTitle } from "@/lib/dateUtils";

function generateId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Exige sessão autenticada — impede acesso direto por link sem login e evita exposição de contatos
    const auth = await requireAuthenticatedUser();
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { data: schedule, error: sErr } = await supabase
      .from("schedules")
      .select("*, departments(name, color, icon)")
      .eq("id", id)
      .limit(1)
      .maybeSingle();

    if (sErr || !schedule) {
      return NextResponse.json({ success: false, error: "Escala não encontrada" }, { status: 404 });
    }

    // Rascunhos só podem ser visualizados pelo líder do departamento ou admin
    if (
      schedule.status !== "published" &&
      !auth.user.is_general_admin &&
      !auth.user.led_department_ids.includes(schedule.department_id)
    ) {
      return NextResponse.json(
        { success: false, error: "Acesso restrito a esta escala." },
        { status: 403 }
      );
    }

    const { data: itemsData, error: iErr } = await supabase
      .from("schedule_items")
      .select("*, roles(name), members(name, phone, is_active)")
      .eq("schedule_id", id)
      .order("date", { ascending: true });

    if (iErr) throw iErr;

    const formattedItems = (itemsData || []).map((it: any) => ({
      id: it.id,
      schedule_id: it.schedule_id,
      date: it.date,
      service_type: it.service_type,
      role_id: it.role_id,
      member_id: it.member_id,
      notes: it.notes || "",
      role_name: it.roles?.name || "",
      member_name: it.members?.name || "",
      member_phone: it.members?.phone || "",
      member_active: it.members?.is_active ?? true,
    }));

    return NextResponse.json(
      {
        success: true,
        data: {
          ...schedule,
          department_name: schedule.departments?.name || "",
          department_color: schedule.departments?.color || "#002F6C",
          department_icon: schedule.departments?.icon || "Calendar",
          title: sanitizeScheduleTitle(schedule.title, schedule.month_year),
          items: formattedItems,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao carregar escala.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { data: existing } = await supabase
      .from("schedules")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ success: false, error: "Escala não encontrada" }, { status: 404 });
    }

    const auth = await requireLeaderUser(existing.department_id);
    if (auth.response) return auth.response;

    const body = await request.json();
    const { title, month_year, author_name, notes, status, items } = body;

    // 1. Validar TODOS os conflitos ANTES de gravar qualquer alteração no banco
    let validItems: any[] = [];
    if (Array.isArray(items)) {
      validItems = items.filter((it: any) => it.date && it.role_id);

      const internalDatesMap = new Map<string, Set<string>>();
      for (const it of validItems) {
        if (!it.member_id) continue;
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

      const assignedItems = validItems.filter((it: any) => it.member_id);
      if (assignedItems.length > 0) {
        const memberIds = [...new Set(assignedItems.map((it: any) => it.member_id))];
        const dates = [...new Set(assignedItems.map((it: any) => it.date))];

        const { data: existingAllocations, error: confErr } = await supabase
          .from("schedule_items")
          .select("id, date, member_id, schedules(id, title, departments(name)), roles(name), members(name)")
          .neq("schedule_id", id)
          .in("member_id", memberIds)
          .in("date", dates);

        if (!confErr && existingAllocations && existingAllocations.length > 0) {
          for (const it of assignedItems) {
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
    }

    // 2. Atualizar cabeçalho somente após todas as validações passarem
    const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (title !== undefined) updatePayload.title = String(title).trim();
    if (month_year !== undefined) updatePayload.month_year = String(month_year).trim();
    if (author_name !== undefined) updatePayload.author_name = String(author_name).trim();
    if (notes !== undefined) updatePayload.notes = String(notes);
    if (status !== undefined && ["draft", "published", "archived"].includes(status)) {
      updatePayload.status = status;
    }

    const { error: updErr } = await supabase
      .from("schedules")
      .update(updatePayload)
      .eq("id", id);
    if (updErr) throw updErr;

    // 3. Atualização por diff (preserva schedule_requests vinculados aos itens mantidos)
    if (Array.isArray(items)) {
      const { data: currentItems } = await supabase
        .from("schedule_items")
        .select("id")
        .eq("schedule_id", id);
      const currentIds = new Set((currentItems || []).map((c: any) => c.id));

      const preparedItems = validItems.map((it: any) => ({
        id: it.id && currentIds.has(it.id) ? it.id : generateId("item"),
        schedule_id: id,
        date: it.date,
        service_type: it.service_type || "Culto de Sábado",
        role_id: it.role_id,
        member_id: it.member_id || null,
        notes: it.notes || "",
      }));

      const keptIds = new Set(preparedItems.map((it) => it.id));
      const idsToDelete = Array.from(currentIds).filter((cid) => !keptIds.has(cid));

      if (idsToDelete.length > 0) {
        await supabase.from("schedule_items").delete().in("id", idsToDelete);
      }

      if (preparedItems.length > 0) {
        const { error: upsertErr } = await supabase
          .from("schedule_items")
          .upsert(preparedItems, { onConflict: "id" });
        if (upsertErr) throw upsertErr;
      }
    }

    return NextResponse.json({ success: true, message: "Escala atualizada com sucesso!" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao atualizar escala.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { schedule_item_id, new_member_id, notes } = body;

    if (!schedule_item_id || !new_member_id) {
      return NextResponse.json(
        { success: false, error: "Item da escala e novo membro são obrigatórios." },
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

    const { data: schedule } = await supabase
      .from("schedules")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!schedule) {
      return NextResponse.json({ success: false, error: "Escala não encontrada" }, { status: 404 });
    }

    const auth = await requireLeaderUser(schedule.department_id);
    if (auth.response) return auth.response;

    const { data: item } = await supabase
      .from("schedule_items")
      .select("*")
      .eq("id", schedule_item_id)
      .eq("schedule_id", id)
      .maybeSingle();

    if (!item) {
      return NextResponse.json(
        { success: false, error: "Item de escala não encontrado nesta escala." },
        { status: 404 }
      );
    }

    const { data: intraDuplicate } = await supabase
      .from("schedule_items")
      .select("id")
      .eq("schedule_id", id)
      .eq("date", item.date)
      .eq("member_id", new_member_id)
      .neq("id", schedule_item_id)
      .maybeSingle();

    if (intraDuplicate) {
      return NextResponse.json(
        {
          success: false,
          error: "Não é permitida duplicidade: Este membro já está alocado nesta mesma data nesta escala.",
        },
        { status: 400 }
      );
    }

    const { data: crossConflict } = await supabase
      .from("schedule_items")
      .select("id, schedules(departments(name)), members(name)")
      .neq("schedule_id", id)
      .eq("date", item.date)
      .eq("member_id", new_member_id)
      .maybeSingle();

    if (crossConflict) {
      const mName = (crossConflict as any).members?.name || "Este membro";
      const dName = (crossConflict as any).schedules?.departments?.name || "outro departamento";
      return NextResponse.json(
        {
          success: false,
          error: `Conflito de escala: ${mName} já está escalado(a) no departamento "${dName}" no dia ${item.date}. Não é permitida duplicidade de membro no mesmo dia.`,
        },
        { status: 400 }
      );
    }

    const updatePayload: Record<string, unknown> = { member_id: new_member_id };
    if (notes !== undefined) updatePayload.notes = notes;

    const { error: patchErr } = await supabase
      .from("schedule_items")
      .update(updatePayload)
      .eq("id", schedule_item_id);
    if (patchErr) throw patchErr;

    return NextResponse.json({
      success: true,
      message: "Membro atualizado na escala com sucesso!",
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao atualizar alocação.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Somente o Administrador Geral pode excluir uma escala completa ou um dia de uma escala pronta
    const auth = await requireAdminUser();
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const dateParam = (searchParams.get("date") || "").trim();

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { data: schedule } = await supabase
      .from("schedules")
      .select("id, department_id, title")
      .eq("id", id)
      .maybeSingle();

    if (!schedule) {
      return NextResponse.json({ success: false, error: "Escala não encontrada" }, { status: 404 });
    }

    // Exclusão de um dia específico da escala pronta
    if (dateParam) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        return NextResponse.json(
          { success: false, error: "Data inválida. Use o formato AAAA-MM-DD." },
          { status: 400 }
        );
      }

      const { data: removedItems, error: delDayErr } = await supabase
        .from("schedule_items")
        .delete()
        .eq("schedule_id", id)
        .eq("date", dateParam)
        .select("id");

      if (delDayErr) throw delDayErr;

      if (!removedItems || removedItems.length === 0) {
        return NextResponse.json(
          { success: false, error: "Nenhum item encontrado nesta escala para a data informada." },
          { status: 404 }
        );
      }

      await supabase
        .from("schedules")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", id);

      return NextResponse.json({
        success: true,
        message: "Dia removido da escala com sucesso!",
        date: dateParam,
        removed_count: removedItems.length,
      });
    }

    // Exclusão da escala completa
    const { error: delErr } = await supabase.from("schedules").delete().eq("id", id);
    if (delErr) throw delErr;

    return NextResponse.json({ success: true, message: "Escala excluída com sucesso!" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao excluir escala.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}