import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAuthenticatedUser } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (auth.response) return auth.response;

    const body = await request.json();
    const currentPassword = String(body.current_password || "");
    const newPassword = String(body.new_password || "");

    if (!currentPassword) {
      return NextResponse.json(
        { success: false, error: "Informe sua senha atual." },
        { status: 400 }
      );
    }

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

    // Reautentica com a senha atual para confirmar identidade antes da troca
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: auth.user.email,
      password: currentPassword,
    });

    if (verifyErr) {
      return NextResponse.json(
        { success: false, error: "A senha atual informada está incorreta." },
        { status: 400 }
      );
    }

    const { error: updateErr } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (updateErr) {
      return NextResponse.json(
        { success: false, error: "Não foi possível atualizar a senha. Tente uma senha diferente." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Senha alterada com sucesso!",
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro interno ao alterar senha.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
