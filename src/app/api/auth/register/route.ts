import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveOrCreateMemberForAuthUser } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").replace(/\D/g, "");
    const password = String(body.password || "");

    if (!name || name.length < 2) {
      return NextResponse.json(
        { success: false, error: "Informe seu nome completo." },
        { status: 400 }
      );
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: "Informe um endereço de e-mail válido." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { success: false, error: "A senha deve ter no mínimo 8 caracteres." },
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
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback`,
        data: {
          full_name: name,
          phone,
        },
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("already registered") || msg.includes("already been registered")) {
        return NextResponse.json(
          { success: false, error: "Este e-mail já está cadastrado. Faça login ou recupere sua senha." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { success: false, error: "Não foi possível concluir o cadastro. Verifique os dados informados." },
        { status: 400 }
      );
    }

    // Se o Supabase retornou sessão ativa imediatamente (confirmação de e-mail desativada),
    // já cria/vincula o registro em public.members e retorna o usuário logado.
    if (data.user && data.session) {
      const sessionUser = await resolveOrCreateMemberForAuthUser(data.user);
      return NextResponse.json({
        success: true,
        requiresEmailConfirmation: false,
        data: sessionUser,
        message: "Conta criada com sucesso!",
      });
    }

    return NextResponse.json({
      success: true,
      requiresEmailConfirmation: true,
      data: null,
      message: "Cadastro realizado! Verifique seu e-mail para confirmar sua conta antes de entrar.",
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro interno ao cadastrar usuário.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
