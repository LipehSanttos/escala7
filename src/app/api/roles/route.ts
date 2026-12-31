import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getSupabase } from "@/lib/supabase";
import { requireLeaderUser } from "@/lib/auth";

export async function GET() {
  try {
    const supabase = getSupabaseAdmin() || getSupabase();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { data, error } = await supabase
      .from("roles")
      .select("*, departments(name, color)")
      .order("name", { ascending: true });

    if (error) throw error;

    const formatted = (data || [])
      .filter((r: any) => {
        if (r.department_id === "recepcao") {
          return (
            r.name?.toLowerCase() === "recepção" ||
            r.id === "role_recepcao" ||
            r.id === "recepcao_padrao"
          );
        }
        return true;
      })
      .map((r: any) => ({
        ...r,
        name: r.department_id === "recepcao" ? "Recepção" : r.name,
        department_name: r.departments?.name || "",
        department_color: r.departments?.color || "#002F6C",
      }));

    return NextResponse.json({ success: true, data: formatted });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao listar funções.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const department_id = String(body.department_id || "").trim();
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();

    if (!department_id || !name) {
      return NextResponse.json(
        { success: false, error: "Departamento e nome da função são obrigatórios." },
        { status: 400 }
      );
    }

    // Somente Administrador ou Líder do respectivo departamento pode criar funções
    const auth = await requireLeaderUser(department_id);
    if (auth.response) return auth.response;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Banco de dados Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const slug = name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "_")
      .slice(0, 20);
    const id = `${department_id}_${slug}_${Date.now().toString().slice(-4)}`;

    const { data, error } = await supabase
      .from("roles")
      .insert({
        id,
        department_id,
        name,
        description,
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao criar função.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
