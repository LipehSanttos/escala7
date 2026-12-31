"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { register } = useAuth();

  const rawNext = searchParams.get("next") || "/";
  const safeNext =
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.includes("://") &&
    !rawNext.includes("\\")
      ? rawNext
      : "/";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const hasMinLength = password.length >= 8;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    if (name.trim().length < 2) {
      setError("Informe seu nome completo.");
      return;
    }
    if (!hasMinLength) {
      setError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }

    setSubmitting(true);
    const res = await register({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      password,
    });
    setSubmitting(false);

    if (res.success) {
      if (res.requiresEmailConfirmation) {
        setSuccessMessage(
          res.message ||
            "Cadastro realizado! Verifique sua caixa de entrada para confirmar o e-mail e fazer login."
        );
      } else {
        router.replace(safeNext);
        router.refresh();
      }
    } else {
      setError(res.error || "Não foi possível criar a conta.");
    }
  };

  return (
    <AuthShell
      title="Criar sua conta"
      subtitle="Se seu e-mail já estiver cadastrado na igreja, seu perfil será vinculado automaticamente."
      footer={
        <>
          Já possui uma conta?{" "}
          <Link
            href={safeNext !== "/" ? `/login?next=${encodeURIComponent(safeNext)}` : "/login"}
            className="font-semibold text-[#002F6C] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002F6C] rounded"
          >
            Entrar
          </Link>
        </>
      }
    >
      {successMessage ? (
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Confirme seu e-mail</p>
              <p className="text-emerald-800">{successMessage}</p>
            </div>
          </div>
          <Link
            href="/login"
            className="w-full min-h-12 px-4 py-3 bg-[#002F6C] hover:bg-[#002454] text-white font-semibold text-sm rounded-xl transition flex items-center justify-center"
          >
            Ir para o login
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <GoogleSignInButton
            nextPath={safeNext}
            label="Cadastrar com Google"
            onError={setError}
          />

          <div className="relative flex items-center py-1" aria-hidden="true">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-xs font-medium text-slate-500">
              ou crie com e-mail
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reg-name" className="block text-sm font-semibold text-slate-800">
                Nome completo
              </label>
              <input
                id="reg-name"
                name="fullname"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                required
                placeholder="Ex: Maria Oliveira"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-12 px-3.5 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C] transition"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-email" className="block text-sm font-semibold text-slate-800">
                E-mail
              </label>
              <input
                id="reg-email"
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
              <label htmlFor="reg-phone" className="block text-sm font-semibold text-slate-800">
                WhatsApp com DDD <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <input
                id="reg-phone"
                name="tel"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                enterKeyHint="next"
                placeholder="(00) 90000-0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-12 px-3.5 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C] transition"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-password" className="block text-sm font-semibold text-slate-800">
                Senha
              </label>
              <p
                id="reg-password-hint"
                className={`text-xs transition ${
                  password.length === 0
                    ? "text-slate-600"
                    : hasMinLength
                    ? "text-emerald-700 font-medium"
                    : "text-amber-700 font-medium"
                }`}
              >
                Use pelo menos 8 caracteres. Você pode usar o gerador de senhas do navegador.
              </p>
              <div className="relative">
                <input
                  id="reg-password"
                  name="new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  enterKeyHint="done"
                  required
                  aria-describedby="reg-password-hint"
                  placeholder="Mínimo de 8 caracteres"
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
              <span>{submitting ? "Criando conta..." : "Criar conta"}</span>
            </button>
          </form>
        </div>
      )}
    </AuthShell>
  );
}

export default function CadastroPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60dvh] flex items-center justify-center text-slate-500 text-sm">
          Carregando cadastro...
        </div>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}
