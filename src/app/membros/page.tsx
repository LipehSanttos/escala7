"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  UserPlus,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  ShieldCheck,
  Baby,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { MemberFormModal } from "@/components/members/MemberFormModal";
import { MemberCardList } from "@/components/members/MemberCardList";
import type { DepartmentItem, MemberRecord } from "@/components/members/types";

type QuickFilter = "all" | "leaders" | "children" | "inactive";

export default function MembrosPage() {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.is_general_admin);

  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [selectedDept, setSelectedDept] = useState("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MemberRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fetchMembersAndDepts = useCallback(async () => {
    const [resMembers, resDepts] = await Promise.all([
      fetch("/api/members", { credentials: "same-origin", cache: "no-store" }).then((r) =>
        r.json()
      ),
      fetch("/api/departments", { credentials: "same-origin", cache: "no-store" }).then((r) =>
        r.json()
      ),
    ]);
    return { resMembers, resDepts };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { resMembers, resDepts } = await fetchMembersAndDepts();
      if (resMembers.success && Array.isArray(resMembers.data)) {
        setMembers(resMembers.data);
      } else if (resMembers.error) {
        setFeedback({ type: "error", text: resMembers.error });
      }
      if (resDepts.success && Array.isArray(resDepts.data)) {
        setDepartments(resDepts.data);
      }
    } catch {
      setFeedback({ type: "error", text: "Erro ao carregar lista de membros." });
    } finally {
      setLoading(false);
    }
  }, [fetchMembersAndDepts]);

  useEffect(() => {
    let active = true;
    fetchMembersAndDepts()
      .then(({ resMembers, resDepts }) => {
        if (!active) return;
        if (resMembers.success && Array.isArray(resMembers.data)) {
          setMembers(resMembers.data);
        } else if (resMembers.error) {
          setFeedback({ type: "error", text: resMembers.error });
        }
        if (resDepts.success && Array.isArray(resDepts.data)) {
          setDepartments(resDepts.data);
        }
      })
      .catch(() => {
        if (active) setFeedback({ type: "error", text: "Erro ao carregar lista de membros." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchMembersAndDepts]);

  const showNotice = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
  };

  const adultMembers = useMemo(
    () => members.filter((m) => !m.is_child),
    [members]
  );

  const pendingLeaders = useMemo(
    () => members.filter((m) => m.leader_status === "pending" && !m.is_leader),
    [members]
  );

  const stats = useMemo(() => {
    const total = members.length;
    const leaders = members.filter((m) => m.is_leader).length;
    const children = members.filter((m) => m.is_child).length;
    const inactive = members.filter((m) => !m.is_active).length;
    return { total, leaders, children, inactive };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");

    return members.filter((m) => {
      if (quickFilter === "leaders" && !m.is_leader) return false;
      if (quickFilter === "children" && !m.is_child) return false;
      if (quickFilter === "inactive" && m.is_active) return false;

      if (selectedDept !== "all") {
        const inDept = m.departments.some((d) => d.department_id === selectedDept);
        if (!inDept) return false;
      }

      if (q) {
        const matchesName = m.name.toLowerCase().includes(q);
        const matchesEmail = (m.email || "").toLowerCase().includes(q);
        const matchesPhone = digits.length > 0 && (m.phone || "").includes(digits);
        const matchesGuardian = m.guardians.some((g) =>
          g.name.toLowerCase().includes(q)
        );
        if (!matchesName && !matchesEmail && !matchesPhone && !matchesGuardian) {
          return false;
        }
      }

      return true;
    });
  }, [members, search, selectedDept, quickFilter]);

  const runAdminAction = async (
    payload: Record<string, unknown>,
    fallbackError: string
  ) => {
    try {
      const res = await fetch("/api/members", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        showNotice("success", data.message || "Operação concluída com sucesso!");
        await loadData();
      } else {
        showNotice("error", data.error || fallbackError);
      }
    } catch {
      showNotice("error", "Erro de conexão ao executar ação.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/members?id=${encodeURIComponent(pendingDelete.id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (data.success) {
        showNotice("success", data.message || "Membro removido com sucesso.");
        setPendingDelete(null);
        await loadData();
      } else {
        showNotice("error", data.error || "Não foi possível remover o membro.");
      }
    } catch {
      showNotice("error", "Erro de conexão ao remover membro.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Membros e Voluntários
          </h1>
          <p className="text-sm text-slate-600">
            Gerencie voluntários, vínculos familiares de menores de idade e permissões por departamento.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingMember(null);
            setModalOpen(true);
          }}
          className="min-h-11 px-4 py-2.5 bg-[#002F6C] hover:bg-[#002454] active:scale-[0.99] text-white text-sm font-bold rounded-xl shadow-xs transition inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          <span>Novo membro</span>
        </button>
      </div>

      {/* Feedback contextual */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border text-sm ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="p-1 text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Resumo quantitativo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-[#002F6C]">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Total</div>
            <div className="text-xl font-extrabold text-slate-900">{stats.total}</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Líderes</div>
            <div className="text-xl font-extrabold text-slate-900">{stats.leaders}</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-700">
            <Baby className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Menores</div>
            <div className="text-xl font-extrabold text-slate-900">{stats.children}</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-slate-100 text-slate-600">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Pendentes</div>
            <div className="text-xl font-extrabold text-slate-900">
              {pendingLeaders.length}
            </div>
          </div>
        </div>
      </div>

      {/* Painel de aprovações pendentes (exclusivo do Admin Geral) */}
      {isAdmin && pendingLeaders.length > 0 && (
        <section
          aria-label="Indicações de liderança pendentes"
          className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
            <Clock className="w-4 h-4 text-amber-700" aria-hidden="true" />
            <span>
              Indicações para liderança aguardando aprovação ({pendingLeaders.length})
            </span>
          </div>

          <div className="space-y-2">
            {pendingLeaders.map((m) => (
              <div
                key={m.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white border border-amber-200/80 rounded-xl p-3"
              >
                <div className="text-sm">
                  <strong className="text-slate-900">{m.name}</strong>
                  {m.leader_nominated_by && (
                    <span className="text-xs text-slate-600 block sm:inline sm:ml-2">
                      indicado por {m.leader_nominated_by}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      runAdminAction(
                        { action: "approve_leader", id: m.id },
                        "Erro ao aprovar liderança."
                      )
                    }
                    className="min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Aprovar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAdminAction(
                        { action: "reject_leader", id: m.id },
                        "Erro ao recusar indicação."
                      )
                    }
                    className="min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Recusar</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Barra de busca e filtros */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Buscar membros"
              placeholder="Buscar por nome, e-mail, WhatsApp ou responsável..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-11 pl-10 pr-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C]"
            />
          </div>

          <div className="relative md:w-64">
            <Filter
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <select
              aria-label="Filtrar por departamento"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full min-h-11 pl-10 pr-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C]"
            >
              <option value="all">Todos os departamentos</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {(
            [
              { id: "all", label: `Todos (${stats.total})` },
              { id: "leaders", label: `Líderes (${stats.leaders})` },
              { id: "children", label: `Menores (${stats.children})` },
              { id: "inactive", label: `Inativos (${stats.inactive})` },
            ] as const
          ).map((tab) => {
            const active = quickFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickFilter(tab.id)}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? "bg-[#002F6C] text-white border-[#002F6C]"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista / Tabela */}
      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <MemberCardList
          members={filteredMembers}
          departments={departments}
          isAdmin={isAdmin}
          currentUserId={user?.id}
          onEdit={(member) => {
            setEditingMember(member);
            setModalOpen(true);
          }}
          onDelete={(member) => setPendingDelete(member)}
          onToggleDeptLeader={(memberId, deptId) =>
            runAdminAction(
              { action: "toggle_dept_leader", id: memberId, department_id: deptId },
              "Erro ao atualizar liderança do departamento."
            )
          }
          onSetSystemRole={(memberId, system_role) =>
            runAdminAction(
              { action: "set_system_role", id: memberId, system_role },
              "Erro ao atualizar papel do membro."
            )
          }
        />
      )}

      {/* Modal nativo de Cadastro / Edição */}
      <MemberFormModal
        open={modalOpen}
        editingMember={editingMember}
        departments={departments}
        adultMembers={adultMembers}
        isAdmin={isAdmin}
        onClose={() => {
          setModalOpen(false);
          setEditingMember(null);
        }}
        onSaved={(message) => {
          showNotice("success", message);
          loadData();
        }}
      />

      {/* Confirmação inline de remoção */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-member-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-6 space-y-4">
            <h2 id="delete-member-title" className="text-base font-bold text-slate-900">
              Remover cadastro?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tem certeza que deseja remover{" "}
              <strong className="text-slate-900">{pendingDelete.name}</strong>? Esta ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
                className="min-h-10 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="min-h-10 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {deleting ? "Removendo..." : "Remover"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
