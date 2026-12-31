"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  User,
  Baby,
  Check,
  Crown,
  Loader2,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";
import { GuardianSelector } from "./GuardianSelector";
import type {
  DepartmentItem,
  MemberFormValues,
  MemberRecord,
} from "./types";

interface MemberFormModalProps {
  open: boolean;
  editingMember: MemberRecord | null;
  departments: DepartmentItem[];
  adultMembers: MemberRecord[];
  isAdmin: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function buildInitialValues(member: MemberRecord | null): MemberFormValues {
  if (!member) {
    return {
      name: "",
      phone: "",
      email: "",
      is_active: true,
      is_leader: false,
      is_child: false,
      guardians: [],
      department_ids: [],
      leader_department_ids: [],
      role_ids: [],
    };
  }

  const guardians =
    member.guardians && member.guardians.length > 0
      ? member.guardians.map((g) => ({
          guardian_id: g.guardian_id,
          relationship: g.relationship || "Responsável",
          is_primary: Boolean(g.is_primary),
        }))
      : member.parent_id
      ? [
          {
            guardian_id: member.parent_id,
            relationship: "Responsável",
            is_primary: true,
          },
        ]
      : [];

  return {
    name: member.name,
    phone: member.phone || "",
    email: member.email || "",
    is_active: member.is_active,
    is_leader: Boolean(
      member.is_leader ||
        member.leader_status === "approved" ||
        member.leader_status === "pending"
    ),
    is_child: Boolean(member.is_child),
    guardians,
    department_ids: member.departments.map((d) => d.department_id),
    leader_department_ids: member.departments
      .filter((d) => d.is_department_leader)
      .map((d) => d.department_id),
    role_ids: member.roles.map((r) => r.role_id),
  };
}

export function MemberFormModal({
  open,
  editingMember,
  departments,
  adultMembers,
  isAdmin,
  onClose,
  onSaved,
}: MemberFormModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const modalKey = `${open ? "open" : "closed"}:${editingMember?.id ?? "new"}`;
  const [prevModalKey, setPrevModalKey] = useState(modalKey);
  const [form, setForm] = useState<MemberFormValues>(() =>
    buildInitialValues(editingMember)
  );
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (modalKey !== prevModalKey) {
    setPrevModalKey(modalKey);
    if (open) {
      setForm(buildInitialValues(editingMember));
      setError("");
    }
  }

  // Sincroniza abertura/fechamento do <dialog> nativo
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    if (open) {
      if (!el.open) {
        el.showModal();
      }
    } else if (el.open) {
      el.close();
    }
  }, [open]);

  const selectableAdults = adultMembers.filter(
    (m) => !m.is_child && m.id !== editingMember?.id
  );

  const setIsChild = (nextIsChild: boolean) => {
    setForm((prev) => ({
      ...prev,
      is_child: nextIsChild,
      is_leader: nextIsChild ? false : prev.is_leader,
      leader_department_ids: nextIsChild ? [] : prev.leader_department_ids,
      email: nextIsChild ? "" : prev.email,
      guardians: nextIsChild ? prev.guardians : [],
    }));
  };

  const toggleDepartment = (dept: DepartmentItem) => {
    setForm((prev) => {
      const exists = prev.department_ids.includes(dept.id);
      if (exists) {
        const deptRoleIds = new Set(dept.roles.map((r) => r.id));
        return {
          ...prev,
          department_ids: prev.department_ids.filter((id) => id !== dept.id),
          leader_department_ids: prev.leader_department_ids.filter(
            (id) => id !== dept.id
          ),
          role_ids: prev.role_ids.filter((rId) => !deptRoleIds.has(rId)),
        };
      }

      // Auto-seleciona função única quando o departamento só possui 1 cargo (ex.: Recepção)
      const autoRoles =
        dept.roles.length === 1 && !prev.role_ids.includes(dept.roles[0].id)
          ? [...prev.role_ids, dept.roles[0].id]
          : prev.role_ids;

      return {
        ...prev,
        department_ids: [...prev.department_ids, dept.id],
        role_ids: autoRoles,
      };
    });
  };

  const toggleRole = (roleId: string, deptId: string) => {
    setForm((prev) => {
      const exists = prev.role_ids.includes(roleId);
      const nextRoles = exists
        ? prev.role_ids.filter((id) => id !== roleId)
        : [...prev.role_ids, roleId];
      const nextDepts =
        !exists && !prev.department_ids.includes(deptId)
          ? [...prev.department_ids, deptId]
          : prev.department_ids;

      return {
        ...prev,
        role_ids: nextRoles,
        department_ids: nextDepts,
      };
    });
  };

  const toggleDeptLeader = (deptId: string) => {
    setForm((prev) => {
      const exists = prev.leader_department_ids.includes(deptId);
      const nextLeaderDepts = exists
        ? prev.leader_department_ids.filter((id) => id !== deptId)
        : [...prev.leader_department_ids, deptId];
      const nextDepts = prev.department_ids.includes(deptId)
        ? prev.department_ids
        : [...prev.department_ids, deptId];

      return {
        ...prev,
        department_ids: nextDepts,
        leader_department_ids: nextLeaderDepts,
        is_leader: nextLeaderDepts.length > 0 || prev.is_leader,
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!form.name.trim()) {
      setError("Informe o nome completo do membro.");
      return;
    }

    if (form.is_child) {
      if (form.guardians.length === 0) {
        setError("Vincule pelo menos um responsável adulto para o menor.");
        return;
      }
    } else {
      const cleanPhone = form.phone.replace(/\D/g, "");
      if (cleanPhone.length < 10) {
        setError("Informe um número de WhatsApp válido com DDD.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const primaryGuardian =
        form.guardians.find((g) => g.is_primary) || form.guardians[0] || null;

      const payload = {
        ...(editingMember ? { id: editingMember.id } : {}),
        name: form.name.trim(),
        phone: form.is_child ? "" : form.phone.trim(),
        email: form.is_child ? "" : form.email.trim(),
        is_active: form.is_active,
        is_child: form.is_child,
        parent_id: form.is_child ? primaryGuardian?.guardian_id || null : null,
        guardian_ids: form.is_child ? form.guardians : [],
        is_leader: form.is_child ? false : form.is_leader,
        department_ids: form.department_ids,
        leader_department_ids: form.is_child ? [] : form.leader_department_ids,
        role_ids: form.role_ids,
      };

      const res = await fetch("/api/members", {
        method: editingMember ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        onSaved(data.message || "Cadastro salvo com sucesso!");
        onClose();
      } else {
        setError(data.error || "Não foi possível salvar o cadastro.");
      }
    } catch {
      setError("Erro de conexão ao salvar membro.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="member-form-title"
      className="m-auto w-[calc(100%-1.5rem)] max-w-2xl max-h-[90dvh] rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl open:flex open:flex-col overflow-hidden"
    >
      {/* Cabeçalho fixo */}
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50/80 shrink-0">
        <div>
          <h1
            id="member-form-title"
            className="text-lg font-bold text-slate-900 leading-tight"
          >
            {editingMember ? "Editar cadastro de membro" : "Novo membro ou voluntário"}
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Preencha os dados pessoais, vínculos familiares e departamentos de atuação.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar formulário"
          className="p-2 min-w-10 min-h-10 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Corpo rolável */}
      <form
        id="member-form"
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto px-5 py-5 space-y-6"
      >
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Seção 1: Tipo de Cadastro */}
        <fieldset className="space-y-2.5">
          <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
            1. Tipo de cadastro
          </legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setIsChild(false)}
              aria-pressed={!form.is_child}
              className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                !form.is_child
                  ? "border-[#002F6C] bg-blue-50/70 ring-1 ring-[#002F6C]/20"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <div
                className={`p-2 rounded-lg shrink-0 ${
                  !form.is_child
                    ? "bg-[#002F6C] text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Membro Titular (Adulto)
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Possui WhatsApp próprio e pode ter conta de login e liderança.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsChild(true)}
              aria-pressed={form.is_child}
              className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                form.is_child
                  ? "border-[#002F6C] bg-blue-50/70 ring-1 ring-[#002F6C]/20"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <div
                className={`p-2 rounded-lg shrink-0 ${
                  form.is_child
                    ? "bg-[#002F6C] text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <Baby className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Menor de Idade (Dependente)
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Vinculado a 1 ou mais responsáveis, herdando o contato principal.
                </div>
              </div>
            </button>
          </div>
        </fieldset>

        {/* Seção 2: Dados Pessoais & Contato / Responsáveis */}
        <fieldset className="space-y-4">
          <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
            2. Dados pessoais e contato
          </legend>

          <div className="space-y-1.5">
            <label
              htmlFor="member-name"
              className="block text-sm font-semibold text-slate-800"
            >
              Nome completo *
            </label>
            <input
              id="member-name"
              type="text"
              required
              autoComplete="name"
              placeholder={
                form.is_child ? "Ex: Lucas Oliveira" : "Ex: João da Silva"
              }
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full min-h-11 px-3.5 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C]"
            />
          </div>

          {form.is_child ? (
            <GuardianSelector
              adults={selectableAdults}
              selected={form.guardians}
              onChange={(guardians) => setForm({ ...form, guardians })}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="member-phone"
                  className="block text-sm font-semibold text-slate-800"
                >
                  WhatsApp com DDD *
                </label>
                <input
                  id="member-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  placeholder="(00) 90000-0000"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full min-h-11 px-3.5 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="member-email"
                  className="block text-sm font-semibold text-slate-800"
                >
                  E-mail para acesso{" "}
                  <span className="font-normal text-slate-500">(opcional)</span>
                </label>
                <input
                  id="member-email"
                  type="email"
                  spellCheck={false}
                  placeholder="membro@exemplo.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full min-h-11 px-3.5 py-2.5 border border-slate-300 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C]"
                />
                <p className="text-[11px] text-slate-500">
                  Ao entrar com este e-mail ou conta Google, o perfil vincula automaticamente.
                </p>
              </div>
            </div>
          )}
        </fieldset>

        {/* Seção 3: Departamentos e Funções */}
        <fieldset className="space-y-3">
          <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
            3. Departamentos e funções
          </legend>
          <p className="text-xs text-slate-600">
            Selecione os ministérios em que o membro atua e marque as funções habilitadas.
          </p>

          <div className="space-y-2.5">
            {departments.map((dept) => {
              const isSelected = form.department_ids.includes(dept.id);
              const isDeptLeader = form.leader_department_ids.includes(dept.id);

              return (
                <div
                  key={dept.id}
                  className={`rounded-xl border transition ${
                    isSelected
                      ? "border-[#002F6C]/50 bg-slate-50/70"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 p-3">
                    <button
                      type="button"
                      onClick={() => toggleDepartment(dept)}
                      aria-pressed={isSelected}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                          isSelected
                            ? "bg-[#002F6C] border-[#002F6C] text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dept.color || "#002F6C" }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {dept.name}
                      </span>
                    </button>

                    {isSelected && isAdmin && !form.is_child && (
                      <button
                        type="button"
                        onClick={() => toggleDeptLeader(dept.id)}
                        aria-pressed={isDeptLeader}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer shrink-0 ${
                          isDeptLeader
                            ? "bg-amber-100 border-amber-300 text-amber-900"
                            : "bg-white border-slate-200 text-slate-600 hover:border-amber-300"
                        }`}
                      >
                        <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isDeptLeader ? "Líder" : "Tornar líder"}</span>
                      </button>
                    )}
                  </div>

                  {isSelected && dept.roles.length > 0 && (
                    <div className="px-3 pb-3 pt-1 border-t border-slate-200/70 flex flex-wrap gap-2">
                      {dept.roles.map((role) => {
                        const roleSelected = form.role_ids.includes(role.id);
                        return (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() => toggleRole(role.id, dept.id)}
                            aria-pressed={roleSelected}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                              roleSelected
                                ? "bg-[#002F6C] text-white border-[#002F6C]"
                                : "bg-white text-slate-700 border-slate-300 hover:border-[#002F6C]"
                            }`}
                          >
                            {role.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>

        {/* Seção 4: Status e Privilégios */}
        <fieldset className="space-y-3">
          <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
            4. Status e liderança
          </legend>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) =>
                  setForm({ ...form, is_active: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#002F6C]"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Membro ativo
                </div>
                <div className="text-xs text-slate-600">
                  Disponível para ser alocado em novas escalas.
                </div>
              </div>
            </label>

            {!form.is_child && (
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_leader}
                  onChange={(e) =>
                    setForm({ ...form, is_leader: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#002F6C]"
                />
                <div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#002F6C]" aria-hidden="true" />
                    {isAdmin ? "Líder de departamento" : "Indicar para liderança"}
                  </div>
                  <div className="text-xs text-slate-600">
                    {isAdmin
                      ? "Aprovado imediatamente como líder no banco."
                      : "Ficará pendente até aprovação do Administrador Geral."}
                  </div>
                </div>
              </label>
            )}
          </div>
        </fieldset>
      </form>

      {/* Rodapé fixo com ações */}
      <div className="flex items-center justify-end gap-2.5 px-5 py-4 border-t border-slate-200 bg-slate-50/90 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 transition cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          form="member-form"
          disabled={submitting}
          className="min-h-11 px-5 py-2.5 rounded-xl bg-[#002F6C] hover:bg-[#002454] active:scale-[0.99] text-white text-sm font-bold shadow-xs transition inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          <span>
            {submitting
              ? "Salvando..."
              : editingMember
              ? "Salvar alterações"
              : "Cadastrar membro"}
          </span>
        </button>
      </div>
    </dialog>
  );
}
