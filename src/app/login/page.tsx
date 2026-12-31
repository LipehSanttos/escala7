"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, AlertCircle, Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  missing_code: "O retorno da autenticação não foi concluído. Tente novamente.",
  server_config: "Autenticação indisponível no momento. Verifique a configuração do Supabase.",
  oauth_start_failed: "Não foi possível iniciar o login com Google. Verifique se o provedor Google está ativo no Supabase.",
  oauth_failed: "Não foi possível validar sua conta Google. Tente novamente.",
  account_inactive: "Sua conta está desativada. Fale com a liderança da igreja.",
  profile_sync_failed: "Erro ao sincronizar seu perfil de membro. Tente novamente.",
};

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const rawNext = searchParams.get("next") || "/";
  const safeNext =
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.includes("://") &&
    !rawNext.includes("\\")
      ? rawNext
      : "/";
  const callbackErrorKey = searchParams.get("error") || "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(OAUTH_ERROR_MESSAGES[callbackErrorKey] || "");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    const res = await login(email.trim(), password);
    setSubmitting(false);

    if (res.success) {
      router.replace(safeNext);
      router.refresh();
    } else {
      setError(res.error || "E-mail ou senha incorretos.");
    }
  };

  return (
    <AuthShell
      title="Entrar na sua conta"
      subtitle="Use sua conta Google ou e-mail e senha para acessar o painel de escalas."
      footer={
        <>
          Ainda não tem conta?{" "}
          <Link
            href={safeNext !== "/" ? `/cadastro?next=${encodeURIComponent(safeNext)}` : "/cadastro"}
            className="font-semibold text-[#002F6C] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002F6C] rounded"
          >
            Criar conta gratuitamente
          </Link>
        </>
      }
    >
      {rawNext !== "/" && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-[#002F6C]"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Faça login para acessar a página solicitada com segurança.</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-4">
        <GoogleSignInButton nextPath={safeNext} onError={setError} />

        <div className="relative flex items-center py-1" aria-hidden="true">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink mx-3 text-xs font-medium text-slate-500">
            ou entre com e-mail
          </span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-sm font-semibold text-slate-800">
              E-mail
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
              placeholder="nome@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-12 px-3.5 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C] transition"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-sm font-semibold text-slate-800">
                Senha
              </label>
              <Link
                href="/recuperar-senha"
                className="text-xs font-semibold text-[#002F6C] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002F6C] rounded"
              >
                Esqueci minha senha
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                placeholder="Digite sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-12 pl-3.5 pr-12 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C] transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-[#002F6C]"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-12 px-4 py-3 bg-[#002F6C] hover:bg-[#002454] active:scale-[0.99] text-white font-semibold text-sm rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002F6C]"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? "Entrando..." : "Entrar"}</span>
          </button>
        </form>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60dvh] flex items-center justify-center text-slate-500 text-sm">
          Carregando acesso...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
