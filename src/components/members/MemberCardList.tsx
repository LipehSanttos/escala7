"use client";

import React, { useState } from "react";
import {
  Phone,
  Mail,
  Edit,
  Trash2,
  Baby,
  Crown,
  ShieldCheck,
  Clock,
  Users,
  ChevronDown,
  Star,
} from "lucide-react";
import {
  formatPhoneDisplay,
  type DepartmentItem,
  type MemberRecord,
} from "./types";

interface MemberCardListProps {
  members: MemberRecord[];
  departments: DepartmentItem[];
  isAdmin: boolean;
  currentUserId?: string;
  onEdit: (member: MemberRecord) => void;
  onDelete: (member: MemberRecord) => void;
  onToggleDeptLeader: (memberId: string, deptId: string) => void;
  onSetSystemRole: (memberId: string, role: "member" | "leader" | "admin") => void;
}

function RoleBadges({ member }: { member: MemberRecord }) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {member.system_role === "admin" && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
          <Crown className="w-3 h-3" aria-hidden="true" />
          Admin Geral
        </span>
      )}
      {member.system_role !== "admin" && member.is_leader && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-[#002F6C] border border-blue-200 text-[11px] font-bold">
          <ShieldCheck className="w-3 h-3" aria-hidden="true" />
          Líder
        </span>
      )}
      {member.leader_status === "pending" && !member.is_leader && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
          <Clock className="w-3 h-3" aria-hidden="true" />
          Indicação pendente
        </span>
      )}
      {member.is_child && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-semibold">
          <Baby className="w-3 h-3" aria-hidden="true" />
          Menor
        </span>
      )}
      {!member.is_active && (
        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
          Inativo
        </span>
      )}
    </div>
  );
}

function FamilySummary({ member }: { member: MemberRecord }) {
  if (member.is_child && member.guardians.length > 0) {
    return (
      <div className="mt-1.5 space-y-1">
        <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
          Responsável(eis)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {member.guardians.map((g) => (
            <span
              key={g.guardian_id}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs border ${
                g.is_primary
                  ? "bg-blue-50 border-blue-200 text-[#002F6C] font-semibold"
                  : "bg-slate-50 border-slate-200 text-slate-700"
              }`}
            >
              {g.is_primary && <Star className="w-3 h-3 fill-current" aria-hidden="true" />}
              <span>
                {g.name} ({g.relationship})
              </span>
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (!member.is_child && member.children.length > 0) {
    return (
      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-xs text-slate-600">
        <Baby className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-hidden="true" />
        <span className="font-medium text-slate-700">Dependentes:</span>
        <span>{member.children.map((c) => c.name).join(", ")}</span>
      </div>
    );
  }

  return null;
}

export function MemberCardList({
  members,
  departments,
  isAdmin,
  currentUserId,
  onEdit,
  onDelete,
  onToggleDeptLeader,
  onSetSystemRole,
}: MemberCardListProps) {
  const [openRoleMenuId, setOpenRoleMenuId] = useState<string | null>(null);

  if (members.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
        <Users className="w-10 h-10 text-slate-300 mx-auto" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-800">
          Nenhum membro encontrado
        </h2>
        <p className="text-sm text-slate-500">
          Ajuste os filtros ou cadastre um novo membro pelo botão acima.
        </p>
      </div>
    );
  }

  const renderPrivilegeMenu = (member: MemberRecord) => {
    if (!isAdmin || member.is_child) return null;
    const isOpen = openRoleMenuId === member.id;
    const isSelf = member.id === currentUserId;

    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenRoleMenuId(isOpen ? null : member.id)}
          aria-expanded={isOpen}
          className="min-h-9 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold transition cursor-pointer"
        >
          <Crown className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Privilégios</span>
          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white border border-slate-200 shadow-xl p-3 z-30 space-y-3 text-left">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Papel no sistema
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(["member", "leader", "admin"] as const).map((role) => {
                  const active = member.system_role === role;
                  const disabled = isSelf && role !== "admin";
                  return (
                    <button
                      key={role}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setOpenRoleMenuId(null);
                        onSetSystemRole(member.id, role);
                      }}
                      className={`px-2 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? "bg-[#002F6C] text-white border-[#002F6C]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {role === "admin"
                        ? "Admin"
                        : role === "leader"
                        ? "Líder"
                        : "Membro"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Liderança por departamento
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {departments.map((d) => {
                  const isDeptLeader = member.departments.some(
                    (md) => md.department_id === d.id && md.is_department_leader
                  );
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setOpenRoleMenuId(null);
                        onToggleDeptLeader(member.id, d.id);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                        isDeptLeader
                          ? "bg-amber-50 text-amber-900 font-semibold"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate">{d.name}</span>
                      <span className="text-[10px] shrink-0">
                        {isDeptLeader ? "Líder ✓" : "Definir"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Visão Mobile / Tablet (Cards empilhados) */}
      <div className="grid grid-cols-1 gap-3 lg:hidden">
        {members.map((member) => {
          const canDelete =
            member.id !== currentUserId &&
            (isAdmin || member.system_role !== "admin");
          const canEdit = isAdmin || member.system_role !== "admin";

          return (
            <article
              key={member.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                      member.is_child
                        ? "bg-sky-100 text-sky-800"
                        : "bg-[#002F6C]/10 text-[#002F6C]"
                    }`}
                    aria-hidden="true"
                  >
                    {member.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {member.name}
                    </h3>
                    <RoleBadges member={member} />
                  </div>
                </div>
              </div>

              <div className="space-y-1 text-xs text-slate-600">
                {member.phone && (
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <a
                      href={`https://wa.me/55${member.phone.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 font-medium hover:underline"
                    >
                      {formatPhoneDisplay(member.phone)}
                    </a>
                    {member.is_child && (
                      <span className="text-slate-400">(responsável)</span>
                    )}
                  </div>
                )}
                {member.email && (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{member.email}</span>
                  </div>
                )}
                <FamilySummary member={member} />
              </div>

              {member.departments.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {member.departments.map((d) => (
                    <span
                      key={d.department_id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: d.department_color || "#002F6C" }}
                        aria-hidden="true"
                      />
                      <span>{d.department_name}</span>
                      {d.is_department_leader && (
                        <Crown className="w-3 h-3 text-amber-600" aria-hidden="true" />
                      )}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 flex-wrap">
                {renderPrivilegeMenu(member)}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(member)}
                    className="min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Editar</span>
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(member)}
                    className="min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Visão Desktop (Tabela semântica acessível) */}
      <div
        role="region"
        aria-label="Lista de membros cadastrados"
        tabIndex={0}
        className="hidden lg:block bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-visible"
      >
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-500">
              <th scope="col" className="py-3.5 px-4">
                Membro e Família
              </th>
              <th scope="col" className="py-3.5 px-4">
                Contato
              </th>
              <th scope="col" className="py-3.5 px-4">
                Departamentos e Funções
              </th>
              <th scope="col" className="py-3.5 px-4 text-right">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {members.map((member) => {
              const canDelete =
                member.id !== currentUserId &&
                (isAdmin || member.system_role !== "admin");
              const canEdit = isAdmin || member.system_role !== "admin";

              return (
                <tr key={member.id} className="hover:bg-slate-50/60 transition align-top">
                  <td className="py-3.5 px-4">
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 ${
                          member.is_child
                            ? "bg-sky-100 text-sky-800"
                            : "bg-[#002F6C]/10 text-[#002F6C]"
                        }`}
                        aria-hidden="true"
                      >
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="font-bold text-slate-900">{member.name}</div>
                        <RoleBadges member={member} />
                        <FamilySummary member={member} />
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-4 text-xs text-slate-600 space-y-1">
                    {member.phone ? (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <a
                          href={`https://wa.me/55${member.phone.replace(/\D/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 font-medium hover:underline whitespace-nowrap"
                        >
                          {formatPhoneDisplay(member.phone)}
                        </a>
                      </div>
                    ) : (
                      <span className="text-slate-400">Sem telefone</span>
                    )}
                    {member.email && (
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        <span className="truncate max-w-[210px]">{member.email}</span>
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1.5">
                        {member.departments.length > 0 ? (
                          member.departments.map((d) => (
                            <span
                              key={d.department_id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-800"
                            >
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: d.department_color || "#002F6C" }}
                                aria-hidden="true"
                              />
                              <span>{d.department_name}</span>
                              {d.is_department_leader && (
                                <Crown
                                  className="w-3 h-3 text-amber-600"
                                  aria-label="Líder do departamento"
                                />
                              )}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400">Sem departamento</span>
                        )}
                      </div>
                      {member.roles.length > 0 && (
                        <div className="text-xs text-slate-500">
                          {member.roles.map((r) => r.role_name).join(" · ")}
                        </div>
                      )}
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      {renderPrivilegeMenu(member)}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(member)}
                          className="min-h-9 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Editar</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(member)}
                          aria-label={`Remover ${member.name}`}
                          className="min-h-9 w-9 inline-flex items-center justify-center rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
