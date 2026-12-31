import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: "Informe um endereço de e-mail válido." },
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

    const origin = new URL(request.url).origin;
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/callback?next=/redefinir-senha`,
    });

    // Mensagem genérica proposital para não permitir enumeração de contas cadastradas
    return NextResponse.json({
      success: true,
      message:
        "Se houver uma conta associada a este e-mail, enviaremos um link para redefinir sua senha em instantes.",
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Erro ao processar solicitação de recuperação.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
