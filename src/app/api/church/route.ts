import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getSupabase } from "@/lib/supabase";
import { getCurrentSessionUser, requireAdminUser } from "@/lib/auth";

const DEFAULT_CHURCH = {
  id: "1",
  name: "Igreja Adventista do Sétimo Dia",
  district: "Distrito Central",
  city: "Boa Vista",
  state: "RR",
  logo_url: "",
};

export async function GET() {
  try {
    const supabase = getSupabaseAdmin() || getSupabase();
    if (!supabase) {
      return NextResponse.json({
        success: true,
        data: DEFAULT_CHURCH,
        authorized_authors: [],
      });
    }

    const sessionUser = await getCurrentSessionUser();
    const { data: churchData } = await supabase.from("churches").select("*").limit(1).maybeSingle();

    let authorizedAuthors: string[] = [];
    if (sessionUser) {
      const [{ data: leadersData }, { data: schedulesData }] = await Promise.all([
        supabase.from("members").select("name").eq("is_leader", true),
        supabase.from("schedules").select("author_name"),
      ]);

      const authorSet = new Set<string>();
      (leadersData || []).forEach((l: any) => l.name && authorSet.add(l.name));
      (schedulesData || []).forEach((s: any) => s.author_name && authorSet.add(s.author_name));
      authorizedAuthors = Array.from(authorSet);
    }

    return NextResponse.json({
      success: true,
      data: churchData || DEFAULT_CHURCH,
      authorized_authors: authorizedAuthors,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao carregar dados da igreja.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    // Somente Administrador Geral autenticado via sessão real pode alterar dados da igreja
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
    const district = String(body.district || "").trim();
    const city = String(body.city || "").trim();
    const state = String(body.state || "").trim().slice(0, 2).toUpperCase();

    if (!name) {
      return NextResponse.json(
        { success: false, error: "O nome da igreja é obrigatório." },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase.from("churches").select("id").limit(1).maybeSingle();
    let updated;
    if (existing) {
      const { data, error } = await supabase
        .from("churches")
        .update({ name, district, city, state, updated_at: new Date().toISOString() })
        .eq("id", existing.id)
        .select()
        .single();
      if (error) throw error;
      updated = data;
    } else {
      const { data, error } = await supabase
        .from("churches")
        .insert({ name, district, city, state })
        .select()
        .single();
      if (error) throw error;
      updated = data;
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao atualizar igreja.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
