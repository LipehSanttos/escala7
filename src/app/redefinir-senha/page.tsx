"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";

export default function RedefinirSenhaPage() {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    if (newPassword.length < 8) {
      setError("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ new_password: newPassword }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccessMessage(data.message || "Senha redefinida com sucesso!");
        setTimeout(() => {
          router.replace("/");
          router.refresh();
        }, 1500);
      } else {
        setError(data.error || "Não foi possível redefinir a senha.");
      }
    } catch {
      setError("Erro de conexão ao redefinir a senha.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Definir nova senha"
      subtitle="Escolha uma nova senha forte com pelo menos 8 caracteres para sua conta."
      footer={
        <Link
          href="/login"
          className="font-semibold text-[#002F6C] hover:underline"
        >
          Voltar para o login
        </Link>
      }
    >
      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="reset-password" className="block text-sm font-semibold text-slate-800">
              Nova senha
            </label>
            <p id="reset-password-hint" className="text-xs text-slate-600">
              Mínimo de 8 caracteres.
            </p>
            <div className="relative">
              <input
                id="reset-password"
                name="new-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                enterKeyHint="done"
                required
                aria-describedby="reset-password-hint"
                placeholder="Digite a nova senha"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-12 pl-3.5 pr-12 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C] transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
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
            className="w-full min-h-12 px-4 py-3 bg-[#002F6C] hover:bg-[#002454] active:scale-[0.99] text-white font-semibold text-sm rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? "Salvando..." : "Salvar nova senha"}</span>
          </button>
        </form>
      )}
    </AuthShell>
  );
}
