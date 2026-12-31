"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { IasdLogo } from "./IasdLogo";
import {
  CalendarDays,
  Users,
  Layers,
  Settings,
  LogOut,
  PlusCircle,
  Menu,
  X,
  Bell,
  KeyRound,
  LogIn,
  UserPlus,
  CheckCircle2,
  Eye,
  EyeOff,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout, changePassword } = useAuth();

  const [openMenuPath, setOpenMenuPath] = useState<string | null>(null);
  const mobileMenuOpen = openMenuPath === pathname;

  // Modal de Alteração de Senha (usuário autenticado)
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [churchInfo, setChurchInfo] = useState({
    name: "Igreja Adventista do Sétimo Dia",
    district: "Distrito Central",
  });

  useEffect(() => {
    fetch("/api/church")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.data) {
          setChurchInfo(data.data);
        }
      })
      .catch(() => {});
  }, []);

  const navLinks = React.useMemo(() => {
    if (!user) {
      return [{ href: "/", label: "Escalas", icon: CalendarDays }];
    }

    if (!user.is_leader) {
      return [
        { href: "/", label: "Início", icon: CalendarDays },
        { href: "/escalas", label: "Escalas", icon: CalendarDays },
      ];
    }

    const links = [
      { href: "/", label: "Início", icon: CalendarDays },
      { href: "/escalas/nova", label: "Nova Escala", icon: PlusCircle },
      { href: "/membros", label: "Membros", icon: Users },
      { href: "/lembretes", label: "Lembretes", icon: Bell },
    ];

    if (user.is_general_admin) {
      links.push(
        { href: "/departamentos", label: "Departamentos", icon: Layers },
        { href: "/configuracoes", label: "Configurações", icon: Settings }
      );
    }

    return links;
  }, [user]);

  const handleLogout = async () => {
    setOpenMenuPath(null);
    await logout();
    router.replace("/");
    router.refresh();
  };

  const openPasswordModal = () => {
    setOpenMenuPath(null);
    setPasswordError("");
    setPasswordSuccess("");
    setCurrentPassword("");
    setNewPassword("");
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setPasswordModalOpen(true);
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");

    if (!currentPassword) {
      setPasswordError("Informe sua senha atual.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }

    setSavingPassword(true);
    const res = await changePassword(currentPassword, newPassword);
    setSavingPassword(false);

    if (res.success) {
      setPasswordSuccess(res.message || "Senha alterada com sucesso!");
      setCurrentPassword("");
      setNewPassword("");
      setTimeout(() => {
        setPasswordModalOpen(false);
        setPasswordSuccess("");
      }, 1600);
    } else {
      setPasswordError(res.error || "Erro ao alterar senha.");
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-[#002F6C] text-white shadow-sm border-b border-[#001D44] pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Marca e Nome da Igreja */}
          <Link
            href="/"
            className="flex items-center gap-2.5 group min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 rounded-lg"
          >
            <div className="bg-white/10 p-1.5 rounded-lg group-hover:bg-white/20 transition shrink-0">
              <IasdLogo className="h-7 w-7 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold leading-tight">
                Escalas Eclesiásticas
              </div>
              <div className="text-sm sm:text-base font-bold text-white leading-tight truncate max-w-[165px] sm:max-w-xs">
                {churchInfo.name}
              </div>
            </div>
          </Link>

          {/* Navegação Desktop */}
          <nav aria-label="Principal" className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive =
                link.href === "/" ? pathname === "/" : pathname?.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                    isActive
                      ? "bg-white/20 text-white ring-1 ring-amber-300/60"
                      : "text-blue-100 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Ações de Conta (Desktop / Tablet) */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            {loading ? (
              <div className="h-9 w-28 rounded-lg bg-white/10 animate-pulse" aria-hidden="true" />
            ) : user ? (
              <div className="flex items-center gap-2 bg-white/10 border border-white/20 px-3 py-1.5 rounded-xl text-xs">
                <div
                  className="w-7 h-7 rounded-full bg-amber-400 text-slate-900 font-bold flex items-center justify-center text-xs shrink-0"
                  aria-hidden="true"
                >
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="max-w-[125px] truncate font-semibold leading-tight" title={user.name}>
                    {user.name}
                  </span>
                  <span className="text-[10px] text-blue-200 leading-tight">
                    {user.is_general_admin
                      ? "Admin Geral"
                      : user.is_leader
                      ? `Líder · ${user.led_department_names?.[0] || "Departamento"}`
                      : "Voluntário"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={openPasswordModal}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-amber-200 text-[11px] font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
                  title="Alterar senha"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">Senha</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center justify-center p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
                  title="Sair da conta"
                  aria-label="Sair da conta"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/cadastro"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-blue-100 hover:text-white hover:bg-white/10 text-xs font-semibold rounded-xl whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Criar conta</span>
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-900 text-xs font-bold rounded-xl whitespace-nowrap transition shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Entrar</span>
                </Link>
              </div>
            )}
          </div>

          {/* Controles Mobile */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            {!loading && !user && (
              <Link
                href="/login"
                className="sm:hidden inline-flex items-center gap-1.5 px-3.5 py-2 min-h-11 bg-amber-400 hover:bg-amber-300 text-slate-900 rounded-lg text-xs font-bold whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Entrar</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setOpenMenuPath((prev) => (prev === pathname ? null : pathname))}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
              aria-label={mobileMenuOpen ? "Fechar menu de navegação" : "Abrir menu de navegação"}
              className="p-2.5 min-w-11 min-h-11 flex items-center justify-center rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Menu Mobile */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-menu"
          aria-label="Navegação mobile"
          className="lg:hidden bg-[#002454] border-t border-white/10 px-4 pt-3 pb-4 space-y-2"
        >
          {user ? (
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{user.name}</div>
                  <div className="text-blue-200 truncate">{user.email}</div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-200 font-semibold shrink-0">
                  {user.is_general_admin
                    ? "Admin"
                    : user.is_leader
                    ? "Líder"
                    : "Voluntário"}
                </span>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={openPasswordModal}
                  className="flex-1 min-h-10 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-amber-200 font-semibold cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Alterar senha</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-10 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sair</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 pb-1">
              <Link
                href="/login"
                className="min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-400 text-slate-900 font-bold text-sm"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Entrar</span>
              </Link>
              <Link
                href="/cadastro"
                className="min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 text-white font-semibold text-sm border border-white/15"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>Criar conta</span>
              </Link>
            </div>
          )}

          <div className="space-y-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive =
                link.href === "/" ? pathname === "/" : pathname?.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 px-3.5 py-3 min-h-11 rounded-xl text-sm font-semibold transition ${
                    isActive
                      ? "bg-white/20 text-white ring-1 ring-amber-300/60"
                      : "text-blue-100 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Modal de Alteração de Senha */}
      {passwordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs text-slate-900"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-sm w-full p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-50 text-amber-700 rounded-lg">
                  <KeyRound className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 id="change-password-title" className="font-bold text-slate-900 text-base">
                  Alterar minha senha
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                aria-label="Fechar"
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {passwordSuccess && (
              <div
                role="status"
                className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg font-semibold flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            {passwordError && (
              <div
                role="alert"
                className="mb-4 p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium"
              >
                {passwordError}
              </div>
            )}

            <form onSubmit={handleChangePasswordSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="modal-current-password"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Senha atual
                </label>
                <div className="relative">
                  <input
                    id="modal-current-password"
                    type={showCurrentPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    placeholder="Digite sua senha atual"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full min-h-11 pl-3 pr-10 py-2 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((v) => !v)}
                    aria-label={showCurrentPassword ? "Ocultar senha atual" : "Mostrar senha atual"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="modal-new-password"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Nova senha
                </label>
                <p id="modal-new-password-hint" className="text-xs text-slate-600">
                  Mínimo de 8 caracteres.
                </p>
                <div className="relative">
                  <input
                    id="modal-new-password"
                    type={showNewPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    aria-describedby="modal-new-password-hint"
                    placeholder="Digite a nova senha"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full min-h-11 pl-3 pr-10 py-2 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? "Ocultar nova senha" : "Mostrar nova senha"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(false)}
                  className="px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-4 py-2.5 bg-[#002F6C] hover:bg-[#002454] text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {savingPassword ? "Salvando..." : "Salvar senha"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}