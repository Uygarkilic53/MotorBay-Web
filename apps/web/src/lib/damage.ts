import {
  BodyPartCondition,
  BodyType,
  CarBodyPartId,
  LanguagePreference,
  getBodyPartsForBodyType,
  type BodyPartDamageEntry,
  type CarBodyPartDefinition,
  type ListingDamageReport,
} from "@repo/shared";
import { getDictionary } from "@/lib/i18n";

export interface BodyPartConditionMeta {
  condition: BodyPartCondition;
  label: string;
  shortLabel: string;
  description: string;
  swatchClass: string;
  badgeClass: string;
  ringClass: string;
  svgFillLight: string;
  svgFillDark: string;
  svgStrokeLight: string;
  svgStrokeDark: string;
  svgTextLight: string;
  svgTextDark: string;
}

export const BODY_PART_CONDITION_ORDER: BodyPartCondition[] = [
  BodyPartCondition.ORIGINAL,
  BodyPartCondition.LOCALLY_PAINTED,
  BodyPartCondition.PAINTED,
  BodyPartCondition.REPLACED,
  BodyPartCondition.FIXED,
  BodyPartCondition.DAMAGED,
];

export const BODY_PART_CONDITION_META: Record<
  BodyPartCondition,
  BodyPartConditionMeta
> = {
  [BodyPartCondition.ORIGINAL]: {
    condition: BodyPartCondition.ORIGINAL,
    label: "Original",
    shortLabel: "Original",
    description: "Factory original, untouched",
    swatchClass:
      "bg-[#E2E8F0] border border-[#94A3B8] dark:bg-[#334155] dark:border-[#64748B]",
    badgeClass:
      "bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] dark:bg-[#334155]/60 dark:text-[#CBD5E1] dark:border-[#475569]",
    ringClass: "border-[#94A3B8] bg-[#F8FAFC] dark:border-[#64748B] dark:bg-[#1E293B]",
    svgFillLight: "#F1F5F9",
    svgFillDark: "#1E293B",
    svgStrokeLight: "#94A3B8",
    svgStrokeDark: "#64748B",
    svgTextLight: "#334155",
    svgTextDark: "#CBD5E1",
  },
  [BodyPartCondition.PAINTED]: {
    condition: BodyPartCondition.PAINTED,
    label: "Painted",
    shortLabel: "Painted",
    description: "Full panel repainted",
    swatchClass: "bg-[#2563EB]",
    badgeClass:
      "bg-[#2563EB]/15 text-[#1D4ED8] border border-[#2563EB]/30 dark:bg-[#2563EB]/25 dark:text-[#93C5FD] dark:border-[#3B82F6]/40",
    ringClass:
      "border-[#2563EB] bg-[#EFF6FF] dark:border-[#3B82F6] dark:bg-[#1E3A8A]/30",
    svgFillLight: "#3B82F6",
    svgFillDark: "#2563EB",
    svgStrokeLight: "#1D4ED8",
    svgStrokeDark: "#60A5FA",
    svgTextLight: "#FFFFFF",
    svgTextDark: "#FFFFFF",
  },
  [BodyPartCondition.LOCALLY_PAINTED]: {
    condition: BodyPartCondition.LOCALLY_PAINTED,
    label: "Locally Painted",
    shortLabel: "Local Paint",
    description: "Partial or spot repaint",
    swatchClass: "bg-[#F59E0B]",
    badgeClass:
      "bg-[#F59E0B]/15 text-[#B45309] border border-[#F59E0B]/35 dark:bg-[#F59E0B]/20 dark:text-[#FCD34D] dark:border-[#F59E0B]/40",
    ringClass:
      "border-[#F59E0B] bg-[#FFFBEB] dark:border-[#FBBF24] dark:bg-[#78350F]/30",
    svgFillLight: "#F59E0B",
    svgFillDark: "#D97706",
    svgStrokeLight: "#B45309",
    svgStrokeDark: "#FCD34D",
    svgTextLight: "#0F172A",
    svgTextDark: "#FFFFFF",
  },
  [BodyPartCondition.REPLACED]: {
    condition: BodyPartCondition.REPLACED,
    label: "Replaced",
    shortLabel: "Replaced",
    description: "Panel replaced with new or OEM part",
    swatchClass: "bg-[#10B981]",
    badgeClass:
      "bg-[#10B981]/15 text-[#047857] border border-[#10B981]/35 dark:bg-[#10B981]/20 dark:text-[#6EE7B7] dark:border-[#10B981]/40",
    ringClass:
      "border-[#10B981] bg-[#ECFDF5] dark:border-[#34D399] dark:bg-[#064E3B]/30",
    svgFillLight: "#10B981",
    svgFillDark: "#059669",
    svgStrokeLight: "#047857",
    svgStrokeDark: "#6EE7B7",
    svgTextLight: "#FFFFFF",
    svgTextDark: "#FFFFFF",
  },
  [BodyPartCondition.FIXED]: {
    condition: BodyPartCondition.FIXED,
    label: "Fixed / Repaired",
    shortLabel: "Fixed",
    description: "Dent or bodywork repaired",
    swatchClass: "bg-[#64748B]",
    badgeClass:
      "bg-[#64748B]/15 text-[#334155] border border-[#64748B]/35 dark:bg-[#64748B]/25 dark:text-[#E2E8F0] dark:border-[#94A3B8]/40",
    ringClass:
      "border-[#64748B] bg-[#F1F5F9] dark:border-[#94A3B8] dark:bg-[#334155]/60",
    svgFillLight: "#64748B",
    svgFillDark: "#475569",
    svgStrokeLight: "#334155",
    svgStrokeDark: "#CBD5E1",
    svgTextLight: "#FFFFFF",
    svgTextDark: "#FFFFFF",
  },
  [BodyPartCondition.DAMAGED]: {
    condition: BodyPartCondition.DAMAGED,
    label: "Damaged",
    shortLabel: "Damaged",
    description: "Visible dent, scratch, or damage",
    swatchClass: "bg-[#EF4444]",
    badgeClass:
      "bg-[#EF4444]/15 text-[#B91C1C] border border-[#EF4444]/35 dark:bg-[#EF4444]/20 dark:text-[#FCA5A5] dark:border-[#EF4444]/40",
    ringClass:
      "border-[#EF4444] bg-[#FEF2F2] dark:border-[#F87171] dark:bg-[#7F1D1D]/30",
    svgFillLight: "#EF4444",
    svgFillDark: "#DC2626",
    svgStrokeLight: "#B91C1C",
    svgStrokeDark: "#FCA5A5",
    svgTextLight: "#FFFFFF",
    svgTextDark: "#FFFFFF",
  },
};

export function getBodyPartConditionMeta(
  condition: BodyPartCondition,
  language: LanguagePreference = LanguagePreference.EN,
): BodyPartConditionMeta {
  const base = BODY_PART_CONDITION_META[condition];
  const localized = getDictionary(language).enums.bodyPartCondition[condition];
  return {
    ...base,
    label: localized.label,
    shortLabel: localized.shortLabel,
    description: localized.description,
  };
}

function getLocalizedPartCopy(
  bodyType: BodyType,
  partId: CarBodyPartId,
  language: LanguagePreference,
): { label: string; shortLabel: string } | null {
  const bodyPartDict = getDictionary(language).enums.bodyPart as Record<
    string,
    { label: string; shortLabel: string }
  >;
  const overrideKey = `${partId}_${bodyType.toLowerCase()}`;
  return bodyPartDict[overrideKey] ?? bodyPartDict[partId] ?? null;
}

export function getLocalizedBodyPartsForBodyType(
  bodyType: BodyType,
  language: LanguagePreference = LanguagePreference.EN,
): CarBodyPartDefinition[] {
  return getBodyPartsForBodyType(bodyType).map((part) => {
    const localized = getLocalizedPartCopy(bodyType, part.id, language);
    return localized
      ? { ...part, label: localized.label, shortLabel: localized.shortLabel }
      : part;
  });
}

export function getLocalizedBodyPartLabel(
  bodyType: BodyType,
  partId: CarBodyPartId,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  const localized = getLocalizedPartCopy(bodyType, partId, language);
  if (localized) return localized.label;
  return partId
    .split("_")
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
}

export function countPartsByCondition(
  parts: Record<string, BodyPartDamageEntry> | undefined,
): Record<BodyPartCondition, number> {
  const counts: Record<BodyPartCondition, number> = {
    [BodyPartCondition.ORIGINAL]: 0,
    [BodyPartCondition.LOCALLY_PAINTED]: 0,
    [BodyPartCondition.PAINTED]: 0,
    [BodyPartCondition.REPLACED]: 0,
    [BodyPartCondition.FIXED]: 0,
    [BodyPartCondition.DAMAGED]: 0,
  };

  if (!parts) return counts;
  for (const entry of Object.values(parts)) {
    if (entry.condition in counts) {
      counts[entry.condition] += 1;
    }
  }
  return counts;
}

export function getNonOriginalParts(
  parts: Record<string, BodyPartDamageEntry> | undefined,
): Array<[string, BodyPartDamageEntry]> {
  if (!parts) return [];
  return Object.entries(parts).filter(
    ([, entry]) =>
      entry.condition !== BodyPartCondition.ORIGINAL ||
      entry.comment.trim().length > 0,
  );
}

export function hasAnyDeclaredDamage(damageReport: ListingDamageReport): boolean {
  const nonOriginalCount = getNonOriginalParts(damageReport.parts).length;
  return (
    damageReport.tramerRecordTry > 0 ||
    nonOriginalCount > 0 ||
    damageReport.paintedParts.length > 0 ||
    damageReport.replacedParts.length > 0
  );
}
