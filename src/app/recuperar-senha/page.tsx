"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSentMessage("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setSentMessage(data.message);
      } else {
        setError(data.error || "Não foi possível enviar o link.");
      }
    } catch {
      setError("Erro de conexão ao solicitar recuperação.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Recuperar senha"
      subtitle="Informe o e-mail da sua conta para receber um link seguro de redefinição."
      footer={
        <>
          Lembrou sua senha?{" "}
          <Link
            href="/login"
            className="font-semibold text-[#002F6C] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002F6C] rounded"
          >
            Voltar ao login
          </Link>
        </>
      }
    >
      {sentMessage ? (
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{sentMessage}</span>
          </div>
          <Link
            href="/login"
            className="w-full min-h-12 px-4 py-3 bg-[#002F6C] hover:bg-[#002454] text-white font-semibold text-sm rounded-xl transition flex items-center justify-center"
          >
            Voltar para o login
          </Link>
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
            <label htmlFor="recover-email" className="block text-sm font-semibold text-slate-800">
              E-mail cadastrado
            </label>
            <input
              id="recover-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="done"
              required
              placeholder="nome@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-12 px-3.5 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C] transition"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-12 px-4 py-3 bg-[#002F6C] hover:bg-[#002454] active:scale-[0.99] text-white font-semibold text-sm rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? "Enviando..." : "Enviar link de recuperação"}</span>
          </button>
        </form>
      )}
    </AuthShell>
  );
}
