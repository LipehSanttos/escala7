"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, CalendarDays, Users } from "lucide-react";
import { IasdLogo } from "@/components/IasdLogo";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="min-h-[calc(100dvh-9rem)] flex items-center justify-center py-4 sm:py-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl shadow-lg shadow-slate-900/5 border border-slate-200/90 overflow-hidden">
        {/* Painel Institucional Esquerdo (Desktop) */}
        <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#002F6C] text-white p-10 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -right-16 -bottom-16 opacity-10 pointer-events-none"
          >
            <IasdLogo className="w-72 h-72 text-white" />
          </div>

          <div className="relative z-10 space-y-6">
            <div className="inline-flex items-center gap-2.5 bg-white/10 border border-white/15 px-3 py-1.5 rounded-lg">
              <IasdLogo className="w-5 h-5 text-amber-300" />
              <span className="text-xs font-semibold tracking-wide text-blue-100">
                escala7 · IASD
              </span>
            </div>

            <div className="space-y-3">
              <h2 className="text-2xl font-bold tracking-tight leading-snug text-white">
                Escalas organizadas com segurança e clareza.
              </h2>
              <p className="text-sm text-blue-100/90 leading-relaxed max-w-[36ch]">
                Acesse suas escalas mensais, solicite trocas com tranquilidade e gerencie departamentos com proteção de dados.
              </p>
            </div>
          </div>

          <ul className="relative z-10 space-y-3.5 text-sm text-blue-100/95">
            <li className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>Contatos e privilégios protegidos no banco de dados</span>
            </li>
            <li className="flex items-start gap-3">
              <CalendarDays className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>Bloqueio automático de conflitos entre ministérios</span>
            </li>
            <li className="flex items-start gap-3">
              <Users className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>Acesso rápido no celular com conta Google ou e-mail</span>
            </li>
          </ul>
        </aside>

        {/* Área do Formulário */}
        <section className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          <div className="w-full max-w-md mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#002F6C] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#002F6C] rounded-md py-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Voltar às escalas públicas
              </Link>

              <div className="flex lg:hidden items-center gap-1.5 text-[#002F6C]">
                <IasdLogo className="w-5 h-5" />
                <span className="text-xs font-bold tracking-tight">escala7</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {title}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">{subtitle}</p>
            </div>

            {children}

            {footer && (
              <div className="pt-4 border-t border-slate-100 text-center text-sm text-slate-600">
                {footer}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
