import { FIELD_LIMITS } from "@repo/shared";

export function sanitizeTaxNumber(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, FIELD_LIMITS.taxNumber.max);
}

export function sanitizePhone(value: string): string {
  const hasLeadingPlus = value.trimStart().startsWith("+");
  const cleaned = value.replace(/[^0-9\s().-]/g, "");
  const result = hasLeadingPlus ? `+${cleaned}` : cleaned;
  return result.slice(0, FIELD_LIMITS.phone.max);
}
