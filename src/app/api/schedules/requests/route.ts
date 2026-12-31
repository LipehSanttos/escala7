import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireAuthenticatedUser, requireLeaderUser } from "@/lib/auth";

function generateId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

// Listar solicitações (somente autenticados; escopado por papel)
export async function GET(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (auth.response) return auth.response;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const schedule_id = searchParams.get("schedule_id");
    const status = searchParams.get("status") || "pending";

    const { data: rawRequests, error: reqErr } = await supabase
      .from("schedule_requests")
      .select("*")
      .order("created_at", { ascending: false });

    if (reqErr) throw reqErr;

    const [itemsRes, membersRes] = await Promise.all([
      supabase
        .from("schedule_items")
        .select("id, date, service_type, schedule_id, roles(name), schedules(department_id)"),
      supabase.from("members").select("id, name, phone"),
    ]);

    const itemMap = new Map((itemsRes.data || []).map((i: any) => [i.id, i]));
    const memberMap = new Map((membersRes.data || []).map((m: any) => [m.id, m]));

    const ownAndDependentIds = new Set([auth.user.id, ...auth.user.dependent_ids]);

    let filtered = rawRequests || [];
    if (schedule_id) {
      filtered = filtered.filter((sr: any) => itemMap.get(sr.schedule_item_id)?.schedule_id === schedule_id);
    }
    if (status !== "all") {
      filtered = filtered.filter((sr: any) => sr.status === status);
    }

    // Membros comuns só visualizam suas próprias solicitações (ou de seus dependentes)
    // Líderes visualizam as dos departamentos que lideram + as próprias
    if (!auth.user.is_general_admin) {
      filtered = filtered.filter((sr: any) => {
        if (ownAndDependentIds.has(sr.member_id) || sr.target_member_id === auth.user.id) {
          return true;
        }
        const itemDeptId = itemMap.get(sr.schedule_item_id)?.schedules?.department_id;
        return Boolean(itemDeptId && auth.user.led_department_ids.includes(itemDeptId));
      });
    }

    const formatted = filtered.map((sr: any) => {
      const it: any = itemMap.get(sr.schedule_item_id);
      const m: any = memberMap.get(sr.member_id);
      const tm: any = sr.target_member_id ? memberMap.get(sr.target_member_id) : null;
      return {
        ...sr,
        date: it?.date || "",
        service_type: it?.service_type || "",
        role_name: it?.roles?.name || "",
        member_name: m?.name || "",
        member_phone: m?.phone || "",
        target_member_name: tm?.name || "",
        target_member_phone: tm?.phone || "",
      };
    });

    return NextResponse.json(
      { success: true, data: formatted },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao listar solicitações.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// Criar solicitação de ausência ou troca (somente para o próprio usuário autenticado ou seus dependentes)
export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (auth.response) return auth.response;

    const body = await request.json();
    const { schedule_item_id, request_type, target_member_id, reason } = body;

    if (!schedule_item_id || !["swap", "absence"].includes(request_type)) {
      return NextResponse.json(
        { success: false, error: "Dados incompletos ou tipo de solicitação inválido." },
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

    const { data: item, error: itemErr } = await supabase
      .from("schedule_items")
      .select("*")
      .eq("id", schedule_item_id)
      .maybeSingle();

    if (itemErr || !item) {
      return NextResponse.json({ success: false, error: "Item de escala não encontrado." }, { status: 404 });
    }

    // Verifica no servidor se a alocação pertence ao usuário logado ou a um menor sob sua responsabilidade
    const allowedMemberIds = new Set([auth.user.id, ...auth.user.dependent_ids]);
    if (!item.member_id || !allowedMemberIds.has(item.member_id)) {
      return NextResponse.json(
        {
          success: false,
          error: "Você só pode solicitar ausência ou troca para uma função onde você ou seu dependente esteja escalado.",
        },
        { status: 403 }
      );
    }

    const reqId = generateId("req");
    const { error: insErr } = await supabase.from("schedule_requests").insert({
      id: reqId,
      schedule_item_id,
      member_id: item.member_id,
      request_type,
      target_member_id: target_member_id || null,
      reason: String(reason || "").trim(),
      status: "pending",
    });

    if (insErr) throw insErr;

    return NextResponse.json({
      success: true,
      message:
        request_type === "absence"
          ? "Aviso de ausência enviado ao líder da escala."
          : "Pedido de troca enviado para aprovação do líder.",
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao enviar solicitação.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// Aprovar ou Rejeitar solicitação (somente líder do departamento ou Administrador Geral)
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { request_id, action, replacement_member_id } = body;

    if (!request_id || !["approve", "reject"].includes(action)) {
      return NextResponse.json({ success: false, error: "Parâmetros inválidos" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { data: req, error: reqErr } = await supabase
      .from("schedule_requests")
      .select(
        `
        *,
        schedule_items!inner(id, schedule_id, date, role_id, member_id, schedules(author_name, department_id, departments(name)))
      `
      )
      .eq("id", request_id)
      .maybeSingle();

    if (reqErr || !req) {
      return NextResponse.json({ success: false, error: "Solicitação não encontrada." }, { status: 404 });
    }

    const scheduleData = req.schedule_items?.schedules;
    const auth = await requireLeaderUser(scheduleData?.department_id);
    if (auth.response) return auth.response;

    const finalMemberId =
      action === "approve"
        ? replacement_member_id || (req.request_type === "swap" ? req.target_member_id : null)
        : null;

    // Validação anti-conflito antes de aprovar substituição/troca
    if (action === "approve" && finalMemberId) {
      const { data: conflict } = await supabase
        .from("schedule_items")
        .select("id, schedules(departments(name)), members(name)")
        .eq("date", req.schedule_items.date)
        .eq("member_id", finalMemberId)
        .neq("id", req.schedule_item_id)
        .maybeSingle();

      if (conflict) {
        const mName = (conflict as any).members?.name || "O substituto";
        const dName = (conflict as any).schedules?.departments?.name || "outro departamento";
        return NextResponse.json(
          {
            success: false,
            error: `Conflito de escala: ${mName} já está escalado(a) no departamento "${dName}" no dia ${req.schedule_items.date}.`,
          },
          { status: 400 }
        );
      }
    }

    const newStatus = action === "approve" ? "approved" : "rejected";

    const { error: updReqErr } = await supabase
      .from("schedule_requests")
      .update({
        status: newStatus,
        reviewed_by: auth.user.name,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", request_id);

    if (updReqErr) throw updReqErr;

    if (action === "approve") {
      if (finalMemberId) {
        const { data: newMember } = await supabase
          .from("members")
          .select("name")
          .eq("id", finalMemberId)
          .maybeSingle();
        const noteText =
          req.request_type === "absence"
            ? `Substituto definido pelo responsável: ${newMember?.name || "Novo membro"}`
            : `Troca confirmada: ${newMember?.name || "Substituto"}`;

        await supabase
          .from("schedule_items")
          .update({ member_id: finalMemberId, notes: noteText })
          .eq("id", req.schedule_item_id);
      } else if (req.request_type === "absence") {
        const { data: origMember } = await supabase
          .from("members")
          .select("name")
          .eq("id", req.member_id)
          .maybeSingle();
        await supabase
          .from("schedule_items")
          .update({
            member_id: null,
            notes: `Pendente: Ausência de ${origMember?.name || "voluntário"} aprovada. Aguardando nova pessoa.`,
          })
          .eq("id", req.schedule_item_id);
      }
    }

    let successMsg = "Solicitação aprovada com sucesso!";
    if (action === "approve") {
      if (replacement_member_id) {
        successMsg = "Nova pessoa definida e escala atualizada com sucesso!";
      } else if (req.request_type === "absence") {
        successMsg =
          "Ausência aprovada! O voluntário foi retirado da escala e a data permanece pendente até a definição de uma nova pessoa.";
      }
    } else {
      successMsg = "Solicitação rejeitada.";
    }

    return NextResponse.json({ success: true, message: successMsg });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao processar solicitação.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}