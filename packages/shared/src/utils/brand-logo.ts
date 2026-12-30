export const CAR_LOGO_CDN_BASE =
  "https://cdn.jsdelivr.net/gh/filippofilip95/car-logos-dataset@v2.9.0/logos/thumb";

const TURKISH_MAP: Record<string, string> = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  İ: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
};

const BRAND_SLUG_ALIASES: Record<string, string> = {
  mercedes: "mercedes-benz",
  "mercedes-amg": "mercedes-benz",
  vw: "volkswagen",
  alfa: "alfa-romeo",
  chevy: "chevrolet",
  landrover: "land-rover",
  astonmartin: "aston-martin",
  rollsroyce: "rolls-royce",
};

export function normalizeBrandLogoSlug(slugOrName: string): string {
  const transliterated = slugOrName.replace(
    /[çÇğĞıİöÖşŞüÜ]/g,
    (ch) => TURKISH_MAP[ch] ?? ch,
  );
  const raw = transliterated
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return BRAND_SLUG_ALIASES[raw] ?? raw;
}

export function resolveBrandLogoUrl(
  slugOrName: string,
  explicitLogoUrl?: string | null,
): string {
  if (
    typeof explicitLogoUrl === "string" &&
    explicitLogoUrl.trim().length > 0
  ) {
    return explicitLogoUrl.trim();
  }
  const slug = normalizeBrandLogoSlug(slugOrName);
  return slug ? `${CAR_LOGO_CDN_BASE}/${slug}.png` : "";
}
