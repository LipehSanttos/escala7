import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const newPassword = String(body.new_password || "");

    if (newPassword.length < 8) {
      return NextResponse.json(
        { success: false, error: "A nova senha deve ter no mínimo 8 caracteres." },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Serviço de autenticação indisponível no servidor." },
        { status: 503 }
      );
    }

    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return NextResponse.json(
        {
          success: false,
          error: "Link de recuperação inválido ou expirado. Solicite uma nova redefinição de senha.",
        },
        { status: 401 }
      );
    }

    const { error: updErr } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (updErr) {
      return NextResponse.json(
        { success: false, error: "Não foi possível redefinir a senha. Escolha uma senha diferente." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Senha redefinida com sucesso! Você já pode acessar o sistema.",
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao redefinir senha.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
