"use client";

import React, { useMemo, useState } from "react";
import { Search, UserPlus, Star, X, Phone, ShieldAlert } from "lucide-react";
import {
  formatPhoneDisplay,
  type GuardianLinkInput,
  type MemberRecord,
} from "./types";

const RELATIONSHIP_OPTIONS = [
  "Mãe",
  "Pai",
  "Responsável Legal",
  "Avô / Avó",
  "Tio / Tia",
  "Responsável",
];

interface GuardianSelectorProps {
  adults: MemberRecord[];
  selected: GuardianLinkInput[];
  onChange: (next: GuardianLinkInput[]) => void;
}

export function GuardianSelector({
  adults,
  selected,
  onChange,
}: GuardianSelectorProps) {
  const [query, setQuery] = useState("");

  const adultMap = useMemo(
    () => new Map(adults.map((a) => [a.id, a])),
    [adults]
  );

  const selectedIds = useMemo(
    () => new Set(selected.map((s) => s.guardian_id)),
    [selected]
  );

  const availableAdults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return adults
      .filter((a) => !selectedIds.has(a.id))
      .filter((a) => {
        if (!q) return true;
        return (
          a.name.toLowerCase().includes(q) ||
          (a.phone || "").includes(q.replace(/\D/g, ""))
        );
      })
      .slice(0, 8);
  }, [adults, selectedIds, query]);

  const addGuardian = (guardianId: string) => {
    const next: GuardianLinkInput[] = [
      ...selected,
      {
        guardian_id: guardianId,
        relationship: "Responsável",
        is_primary: selected.length === 0,
      },
    ];
    onChange(next);
    setQuery("");
  };

  const removeGuardian = (guardianId: string) => {
    const remaining = selected.filter((g) => g.guardian_id !== guardianId);
    if (remaining.length > 0 && !remaining.some((g) => g.is_primary)) {
      remaining[0] = { ...remaining[0], is_primary: true };
    }
    onChange(remaining);
  };

  const setPrimary = (guardianId: string) => {
    onChange(
      selected.map((g) => ({
        ...g,
        is_primary: g.guardian_id === guardianId,
      }))
    );
  };

  const updateRelationship = (guardianId: string, relationship: string) => {
    onChange(
      selected.map((g) =>
        g.guardian_id === guardianId ? { ...g, relationship } : g
      )
    );
  };

  const primaryGuardian =
    selected.find((g) => g.is_primary) || selected[0] || null;
  const primaryAdult = primaryGuardian
    ? adultMap.get(primaryGuardian.guardian_id)
    : null;

  return (
    <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
      <div className="space-y-1">
        <div className="text-sm font-bold text-[#002F6C]">
          Responsável(eis) pelo menor
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          Vincule <strong>1 ou mais adultos</strong> (ex.: pai e mãe). O WhatsApp do responsável principal será herdado automaticamente para avisos e escalas.
        </p>
      </div>

      {/* Lista de responsáveis já vinculados */}
      {selected.length > 0 ? (
        <div className="space-y-2">
          {selected.map((g) => {
            const adult = adultMap.get(g.guardian_id);
            if (!adult) return null;
            return (
              <div
                key={g.guardian_id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-white border ${
                  g.is_primary
                    ? "border-[#002F6C] ring-1 ring-[#002F6C]/15"
                    : "border-slate-200"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-900 truncate">
                      {adult.name}
                    </span>
                    {g.is_primary && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#002F6C]/10 text-[#002F6C] text-[11px] font-bold">
                        <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                        Principal
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-0.5">
                    <Phone className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    <span>
                      {adult.phone
                        ? formatPhoneDisplay(adult.phone)
                        : "Sem WhatsApp cadastrado"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <select
                    aria-label={`Parentesco de ${adult.name}`}
                    value={g.relationship}
                    onChange={(e) =>
                      updateRelationship(g.guardian_id, e.target.value)
                    }
                    className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white"
                  >
                    {RELATIONSHIP_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>

                  {!g.is_primary && (
                    <button
                      type="button"
                      onClick={() => setPrimary(g.guardian_id)}
                      className="h-9 px-2.5 rounded-lg border border-slate-300 hover:border-[#002F6C] hover:text-[#002F6C] text-xs font-semibold text-slate-700 bg-white transition cursor-pointer"
                    >
                      Definir principal
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => removeGuardian(g.guardian_id)}
                    aria-label={`Remover ${adult.name} como responsável`}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
          <span>Selecione pelo menos um responsável adulto abaixo.</span>
        </div>
      )}

      {/* Buscador de adultos para adicionar */}
      <div className="space-y-2 pt-1">
        <label
          htmlFor="guardian-search"
          className="block text-xs font-semibold text-slate-700"
        >
          {selected.length === 0
            ? "Buscar responsável cadastrado"
            : "Adicionar outro responsável (opcional)"}
        </label>
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="guardian-search"
            type="search"
            placeholder="Digite o nome ou telefone do responsável..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full min-h-11 pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#002F6C]/25 focus:border-[#002F6C]"
          />
        </div>

        {adults.length === 0 ? (
          <p className="text-xs text-slate-500">
            Nenhum membro adulto cadastrado ainda. Cadastre o responsável primeiro.
          </p>
        ) : availableAdults.length > 0 ? (
          <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
            {availableAdults.map((adult) => (
              <button
                key={adult.id}
                type="button"
                onClick={() => addGuardian(adult.id)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-slate-50 transition cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {adult.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {adult.phone ? formatPhoneDisplay(adult.phone) : "Sem WhatsApp"}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#002F6C]/10 text-[#002F6C] text-xs font-semibold shrink-0">
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Vincular
                </span>
              </button>
            ))}
          </div>
        ) : query.trim() ? (
          <p className="text-xs text-slate-500 px-1">
            Nenhum adulto encontrado para &ldquo;{query.trim()}&rdquo;.
          </p>
        ) : null}
      </div>

      {primaryAdult && (
        <div className="text-xs text-slate-700 bg-white/80 border border-blue-100 rounded-lg px-3 py-2">
          Contato herdado nas escalas:{" "}
          <strong>
            {primaryAdult.phone
              ? formatPhoneDisplay(primaryAdult.phone)
              : "responsável sem WhatsApp"}
          </strong>{" "}
          ({primaryAdult.name})
        </div>
      )}
    </div>
  );
}
