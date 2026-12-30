"use client";

import { useState } from "react";
import {
  BodyPartCondition,
  BodyType,
  CarBodyPartId,
  type ListingDamageReport,
} from "@repo/shared";
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import {
  BodyConditionLegend,
  CarBodyDiagram,
} from "@/components/car-body-diagram";
import {
  BODY_PART_CONDITION_ORDER,
  countPartsByCondition,
  getBodyPartConditionMeta,
  getLocalizedBodyPartLabel,
  getLocalizedBodyPartsForBodyType,
  getNonOriginalParts,
  hasAnyDeclaredDamage,
} from "@/lib/damage";
import { formatPrice, getBodyTypeLabel } from "@/lib/format";
import { useI18n } from "@/providers/auth-provider";

interface ListingDamageReportProps {
  bodyType: BodyType;
  damageReport: ListingDamageReport;
  compact?: boolean;
}

export function ListingDamageReport({
  bodyType,
  damageReport,
  compact = false,
}: ListingDamageReportProps) {
  const { language, dict, fmt } = useI18n();
  const [selectedPartId, setSelectedPartId] = useState<CarBodyPartId | null>(
    null,
  );

  const partsMap = damageReport.parts ?? {};
  const partDefs = getLocalizedBodyPartsForBodyType(bodyType, language);
  const validPartIds = new Set<string>(partDefs.map((p) => p.id));

  const validParts: Record<string, { condition: BodyPartCondition; comment: string }> = {};
  for (const [partId, entry] of Object.entries(partsMap)) {
    if (validPartIds.has(partId)) {
      validParts[partId] = entry;
    }
  }

  const nonOriginalEntries = getNonOriginalParts(validParts);
  const counts = countPartsByCondition(validParts);
  const hasAnyDamage = hasAnyDeclaredDamage({
    ...damageReport,
    parts: validParts,
  });
  const hasStructuredParts = nonOriginalEntries.length > 0;
  const hasLegacyLists =
    !hasStructuredParts &&
    (damageReport.paintedParts.length > 0 ||
      damageReport.replacedParts.length > 0);

  const selectedEntry = selectedPartId ? validParts[selectedPartId] : null;
  const selectedLabel = selectedPartId
    ? getLocalizedBodyPartLabel(bodyType, selectedPartId, language)
    : null;

  return (
    <section
      className={`rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] ${
        compact ? "p-4 dark:bg-[#0B1120]" : "p-6 dark:bg-[#1E293B]"
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2
            className={`font-display font-bold text-[#0F172A] dark:text-white ${
              compact ? "text-sm" : "text-lg"
            }`}
          >
            {dict.damage.title}
          </h2>
          <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#94A3B8]">
            {getBodyTypeLabel(bodyType, language)}
          </span>
        </div>

        {!hasAnyDamage ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/15 px-3 py-1 text-xs font-semibold text-[#059669] dark:text-[#34D399]">
            <ShieldCheck className="h-4 w-4" />
            {dict.damage.cleanReport}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/15 px-3 py-1 text-xs font-semibold text-[#B45309] dark:text-[#FBBF24]">
            <AlertTriangle className="h-4 w-4" />
            {fmt(dict.damage.nonOriginalCount, {
              count: nonOriginalEntries.length,
            })}
          </span>
        )}
      </div>

      {/* Summary Bar */}
      <div className="mt-4 flex flex-wrap items-stretch gap-3">
        <div className="min-w-[160px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 dark:border-[#334155] dark:bg-[#0B1120]">
          <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
            {dict.damage.tramerRecord}
          </p>
          <p className="mt-0.5 font-display text-base font-extrabold tabular-nums text-[#0F172A] dark:text-white">
            {formatPrice(damageReport.tramerRecordTry, "TRY")}
          </p>
        </div>

        <div className="flex flex-1 flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 dark:border-[#334155] dark:bg-[#0B1120]">
          {nonOriginalEntries.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] dark:text-[#34D399]">
              <CheckCircle2 className="h-4 w-4" />
              {hasLegacyLists
                ? dict.damage.panelListTitle
                : dict.damage.allOriginal}
            </span>
          ) : (
            BODY_PART_CONDITION_ORDER.filter(
              (cond) => cond !== BodyPartCondition.ORIGINAL && counts[cond] > 0,
            ).map((cond) => {
              const meta = getBodyPartConditionMeta(cond, language);
              return (
                <span
                  key={cond}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${meta.badgeClass}`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${meta.swatchClass}`}
                    aria-hidden="true"
                  />
                  {counts[cond]} {meta.shortLabel}
                </span>
              );
            })
          )}
        </div>
      </div>

      {/* Interactive Diagram + Notes */}
      <div
        className={`mt-5 grid gap-5 ${compact ? "grid-cols-1" : "lg:grid-cols-12"}`}
      >
        <div className={compact ? "space-y-3" : "space-y-3 lg:col-span-5"}>
          <CarBodyDiagram
            bodyType={bodyType}
            parts={validParts}
            selectedPartId={selectedPartId}
            onSelectPart={(partId) =>
              setSelectedPartId((prev) => (prev === partId ? null : partId))
            }
            interactive
            compact={compact}
          />
          <BodyConditionLegend compact />
        </div>

        <div className={compact ? "space-y-3" : "space-y-3 lg:col-span-7"}>
          {selectedPartId && selectedLabel && !selectedEntry && (
            <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-3 text-xs text-[#047857] dark:text-[#6EE7B7]">
              <span className="font-bold">{selectedLabel}:</span>{" "}
              {dict.enums.bodyPartCondition.ORIGINAL.description}
            </div>
          )}

          {hasStructuredParts ? (
            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                {dict.damage.panelListTitle} ({nonOriginalEntries.length})
              </p>
              <ul className="space-y-2">
                {nonOriginalEntries.map(([partId, entry]) => {
                  const meta = getBodyPartConditionMeta(entry.condition, language);
                  const label = getLocalizedBodyPartLabel(
                    bodyType,
                    partId as CarBodyPartId,
                    language,
                  );
                  const isSelected = selectedPartId === partId;
                  return (
                    <li key={partId}>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPartId((prev) =>
                            prev === partId ? null : (partId as CarBodyPartId),
                          )
                        }
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          isSelected
                            ? `${meta.ringClass} shadow-xs`
                            : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1] dark:border-[#334155] dark:bg-[#0B1120] dark:hover:border-[#475569]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#0F172A] dark:text-white">
                            {label}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${meta.swatchClass}`}
                              aria-hidden="true"
                            />
                            {meta.label}
                          </span>
                        </div>
                        {entry.comment.trim() && (
                          <p className="mt-1.5 flex items-start gap-1.5 text-xs text-[#475569] dark:text-[#CBD5E1]">
                            <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-[#94A3B8]" />
                            <span>{entry.comment}</span>
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : hasLegacyLists ? (
            <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#334155] dark:bg-[#0B1120]">
              {damageReport.paintedParts.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-[#1D4ED8] dark:text-[#93C5FD]">
                    {dict.damage.paintedPartsLegacy}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {damageReport.paintedParts.map((part) => (
                      <span
                        key={part}
                        className="rounded-full bg-[#2563EB]/15 px-2.5 py-0.5 text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD]"
                      >
                        {part}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {damageReport.replacedParts.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-[#047857] dark:text-[#6EE7B7]">
                    {dict.damage.replacedPartsLegacy}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {damageReport.replacedParts.map((part) => (
                      <span
                        key={part}
                        className="rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-xs font-medium text-[#047857] dark:text-[#6EE7B7]"
                      >
                        {part}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-full min-h-[120px] flex-col items-center justify-center rounded-xl border border-dashed border-[#10B981]/40 bg-[#10B981]/5 p-6 text-center">
              <ShieldCheck className="h-8 w-8 text-[#10B981]" />
              <p className="mt-2 text-sm font-bold text-[#0F172A] dark:text-white">
                {dict.damage.cleanReport}
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#64748B] dark:text-[#94A3B8]">
                {dict.damage.cleanDescription}
              </p>
            </div>
          )}

          {damageReport.summary && (
            <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#334155] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1]">
              {damageReport.summary}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
