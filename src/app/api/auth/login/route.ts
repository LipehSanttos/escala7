import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveOrCreateMemberForAuthUser } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { success: false, error: "Informe um endereço de e-mail válido." },
        { status: 400 }
      );
    }

    if (!password) {
      return NextResponse.json(
        { success: false, error: "Informe sua senha de acesso." },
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

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      const isUnconfirmed = error?.message?.toLowerCase().includes("email not confirmed");
      return NextResponse.json(
        {
          success: false,
          error: isUnconfirmed
            ? "Confirme seu e-mail antes de acessar. Verifique sua caixa de entrada e spam."
            : "E-mail ou senha incorretos.",
        },
        { status: 401 }
      );
    }

    const sessionUser = await resolveOrCreateMemberForAuthUser(data.user);
    if (!sessionUser) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          success: false,
          error: "Sua conta está desativada. Fale com a liderança da igreja.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      data: sessionUser,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro interno ao autenticar.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}