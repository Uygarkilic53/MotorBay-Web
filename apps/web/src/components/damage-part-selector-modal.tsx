"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BodyPartCondition,
  BodyType,
  CarBodyPartId,
  type BodyPartDamageEntry,
} from "@repo/shared";
import { MessageSquareText, RotateCcw, X } from "lucide-react";
import {
  BodyConditionLegend,
  CarBodyDiagram,
} from "@/components/car-body-diagram";
import {
  BODY_PART_CONDITION_ORDER,
  getBodyPartConditionMeta,
  getLocalizedBodyPartLabel,
  getLocalizedBodyPartsForBodyType,
} from "@/lib/damage";
import { getBodyTypeLabel } from "@/lib/format";
import { useI18n } from "@/providers/auth-provider";

interface DamagePartSelectorModalProps {
  open: boolean;
  bodyType: BodyType;
  initialParts: Record<string, BodyPartDamageEntry>;
  onClose: () => void;
  onSave: (parts: Record<string, BodyPartDamageEntry>) => void;
}

const MAX_COMMENT_LENGTH = 300;

export function DamagePartSelectorModal({
  open,
  bodyType,
  initialParts,
  onClose,
  onSave,
}: DamagePartSelectorModalProps) {
  const { language, dict } = useI18n();
  const partDefs = useMemo(
    () => getLocalizedBodyPartsForBodyType(bodyType, language),
    [bodyType, language],
  );
  const validPartIds = useMemo(
    () => new Set<string>(partDefs.map((p) => p.id)),
    [partDefs],
  );

  const [draftParts, setDraftParts] = useState<
    Record<string, BodyPartDamageEntry>
  >({});
  const [selectedPartId, setSelectedPartId] = useState<CarBodyPartId>(
    CarBodyPartId.HOOD,
  );

  useEffect(() => {
    if (!open) return;

    const cleaned: Record<string, BodyPartDamageEntry> = {};
    for (const [partId, entry] of Object.entries(initialParts)) {
      if (!validPartIds.has(partId)) continue;
      if (
        entry.condition === BodyPartCondition.ORIGINAL &&
        !entry.comment.trim()
      ) {
        continue;
      }
      cleaned[partId] = {
        condition: entry.condition,
        comment: entry.comment,
      };
    }

    setDraftParts(cleaned);
    const firstMarked = partDefs.find((p) => p.id in cleaned);
    setSelectedPartId(firstMarked?.id ?? partDefs[0]?.id ?? CarBodyPartId.HOOD);
  }, [open, initialParts, validPartIds, partDefs]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const activeEntry: BodyPartDamageEntry = draftParts[selectedPartId] ?? {
    condition: BodyPartCondition.ORIGINAL,
    comment: "",
  };
  const activePartLabel = getLocalizedBodyPartLabel(
    bodyType,
    selectedPartId,
    language,
  );

  const markedEntries = partDefs
    .filter((def) => {
      const entry = draftParts[def.id];
      return (
        entry &&
        (entry.condition !== BodyPartCondition.ORIGINAL ||
          entry.comment.trim().length > 0)
      );
    })
    .map((def) => ({
      def,
      entry: draftParts[def.id]!,
    }));

  function setPartCondition(condition: BodyPartCondition) {
    setDraftParts((prev) => {
      const next = { ...prev };
      if (condition === BodyPartCondition.ORIGINAL) {
        delete next[selectedPartId];
      } else {
        const existingComment = prev[selectedPartId]?.comment ?? "";
        next[selectedPartId] = {
          condition,
          comment: existingComment,
        };
      }
      return next;
    });
  }

  function setPartComment(comment: string) {
    const trimmedMax = comment.slice(0, MAX_COMMENT_LENGTH);
    setDraftParts((prev) => {
      const existing = prev[selectedPartId];
      if (!existing && !trimmedMax.trim()) {
        return prev;
      }
      return {
        ...prev,
        [selectedPartId]: {
          condition: existing?.condition ?? BodyPartCondition.ORIGINAL,
          comment: trimmedMax,
        },
      };
    });
  }

  function removePart(partId: CarBodyPartId) {
    setDraftParts((prev) => {
      const next = { ...prev };
      delete next[partId];
      return next;
    });
  }

  function handleResetAll() {
    setDraftParts({});
  }

  function handleSave() {
    const sanitized: Record<string, BodyPartDamageEntry> = {};
    for (const [partId, entry] of Object.entries(draftParts)) {
      if (!validPartIds.has(partId)) continue;
      const trimmedComment = entry.comment.trim();
      if (
        entry.condition === BodyPartCondition.ORIGINAL &&
        trimmedComment.length === 0
      ) {
        continue;
      }
      sanitized[partId] = {
        condition: entry.condition,
        comment: trimmedComment,
      };
    }
    onSave(sanitized);
    onClose();
  }

  const originalCount = partDefs.length - markedEntries.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="damage-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4 sm:px-6 dark:border-[#334155]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="damage-modal-title"
                className="font-display text-lg font-bold text-[#0F172A] dark:text-white"
              >
                {dict.damage.inspectionModalTitle}
              </h2>
              <span className="rounded-full bg-[#2563EB]/10 px-2.5 py-0.5 text-xs font-bold text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
                {getBodyTypeLabel(bodyType, language)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              {dict.damage.clickPanelHint}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {markedEntries.length > 0 && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {dict.damage.resetAll}
              </button>
            )}
            <button
              type="button"
              aria-label={dict.damage.closeModal}
              onClick={onClose}
              className="rounded-xl p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#334155] dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left column: Diagram + Legend */}
            <div className="space-y-4 lg:col-span-5">
              <CarBodyDiagram
                bodyType={bodyType}
                parts={draftParts}
                selectedPartId={selectedPartId}
                onSelectPart={setSelectedPartId}
                interactive
              />
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  {dict.damage.legendTitle}
                </p>
                <BodyConditionLegend />
              </div>
            </div>

            {/* Right column: Selected part editor + Marked summary */}
            <div className="flex flex-col gap-5 lg:col-span-7">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5 dark:border-[#334155] dark:bg-[#0B1120]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="inspection-part-select"
                    className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]"
                  >
                    Selected Body Part
                  </label>
                  {activeEntry.condition !== BodyPartCondition.ORIGINAL && (
                    <button
                      type="button"
                      onClick={() => setPartCondition(BodyPartCondition.ORIGINAL)}
                      className="text-xs font-semibold text-[#64748B] underline-offset-2 hover:text-[#0F172A] hover:underline dark:text-[#94A3B8] dark:hover:text-white"
                    >
                      {dict.damage.resetToOriginal}
                    </button>
                  )}
                </div>

                <select
                  id="inspection-part-select"
                  value={selectedPartId}
                  onChange={(e) =>
                    setSelectedPartId(e.target.value as CarBodyPartId)
                  }
                  className="mt-2 w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                >
                  {partDefs.map((part) => {
                    const entry = draftParts[part.id];
                    const condLabel = entry
                      ? getBodyPartConditionMeta(entry.condition, language).label
                      : dict.enums.bodyPartCondition.ORIGINAL.label;
                    return (
                      <option key={part.id} value={part.id}>
                        {part.label} — {condLabel}
                      </option>
                    );
                  })}
                </select>

                <div className="mt-4">
                  <p className="mb-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    Condition for{" "}
                    <span className="font-bold text-[#0F172A] dark:text-white">
                      {activePartLabel}
                    </span>
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {BODY_PART_CONDITION_ORDER.map((condition) => {
                      const meta = getBodyPartConditionMeta(condition, language);
                      const isActive = activeEntry.condition === condition;
                      return (
                        <button
                          key={condition}
                          type="button"
                          onClick={() => setPartCondition(condition)}
                          className={`flex flex-col items-start rounded-xl border-2 p-2.5 text-left transition ${
                            isActive
                              ? `${meta.ringClass} shadow-xs`
                              : "border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1] dark:border-[#334155] dark:bg-[#1E293B] dark:hover:border-[#475569]"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-3 w-3 shrink-0 rounded-full ${meta.swatchClass}`}
                              aria-hidden="true"
                            />
                            <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                              {meta.shortLabel}
                            </span>
                          </div>
                          <span className="mt-1 text-[10px] leading-tight text-[#64748B] dark:text-[#94A3B8]">
                            {meta.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeEntry.condition !== BodyPartCondition.ORIGINAL && (
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="part-damage-comment"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                      >
                        <MessageSquareText className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                        Note for {activePartLabel} (optional)
                      </label>
                      <span className="text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                        {activeEntry.comment.length}/{MAX_COMMENT_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="part-damage-comment"
                      rows={3}
                      maxLength={MAX_COMMENT_LENGTH}
                      value={activeEntry.comment}
                      onChange={(e) => setPartComment(e.target.value)}
                        placeholder={dict.damage.commentPlaceholder}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                    />
                  </div>
                )}
              </div>

              {/* Marked Parts List */}
              <div className="flex-1 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 dark:border-[#334155] dark:bg-[#0B1120]">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    Marked Parts ({markedEntries.length})
                  </h3>
                  <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Click to edit
                  </span>
                </div>

                {markedEntries.length === 0 ? (
                  <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-3 text-xs font-semibold text-[#047857] dark:text-[#6EE7B7]">
                    All {partDefs.length} panels are marked as factory original.
                  </div>
                ) : (
                  <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {markedEntries.map(({ def, entry }) => {
                      const meta = getBodyPartConditionMeta(entry.condition, language);
                      const isSelected = selectedPartId === def.id;
                      return (
                        <li
                          key={def.id}
                          className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 transition ${
                            isSelected
                              ? "border-[#2563EB] bg-[#EFF6FF]/60 dark:border-[#60A5FA] dark:bg-[#2563EB]/10"
                              : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1] dark:border-[#334155] dark:bg-[#1E293B]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedPartId(def.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                              >
                                <span
                                  className={`h-2 w-2 rounded-full ${meta.swatchClass}`}
                                  aria-hidden="true"
                                />
                                {meta.label}
                              </span>
                              <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                                {def.label}
                              </span>
                            </div>
                            {entry.comment.trim() && (
                              <p className="mt-1 line-clamp-2 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                                {entry.comment}
                              </p>
                            )}
                          </button>

                          <button
                            type="button"
                            aria-label={`Reset ${def.label} to original`}
                            onClick={() => removePart(def.id)}
                            className="rounded-lg p-1 text-[#64748B] transition hover:bg-rose-50 hover:text-rose-600 dark:text-[#94A3B8] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 sm:px-6 dark:border-[#334155] dark:bg-[#0B1120]">
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            <span className="font-bold text-[#0F172A] dark:text-white">
              {markedEntries.length}
            </span>{" "}
            part(s) marked ·{" "}
            <span className="font-bold text-[#0F172A] dark:text-white">
              {originalCount}
            </span>{" "}
            original
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:hover:bg-[#334155]"
            >
              {dict.common.cancel}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-[#2563EB] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
            >
              {dict.damage.saveInspection}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
