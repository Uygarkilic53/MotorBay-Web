export function getMaxVehicleYear(): number {
  return new Date().getFullYear() + 1;
}

export const FIELD_LIMITS = {
  email: { max: 255 },
  password: { min: 8, max: 128 },
  fullName: { min: 2, max: 100 },
  phone: { min: 7, max: 20, minDigits: 7, maxDigits: 15 },
  companyName: { min: 2, max: 120 },
  taxNumber: { min: 5, max: 20 },
  city: { min: 2, max: 60 },
  district: { min: 2, max: 60 },
  address: { min: 5, max: 300 },
  logoUrl: { max: 500 },
  listingTitle: { min: 5, max: 160 },
  listingDescription: { min: 20, max: 5000 },
  listingPrice: { min: 1, max: 1_000_000_000 },
  listingYear: { min: 1950 },
  listingMileage: { min: 0, max: 2_000_000 },
  listingColor: { min: 2, max: 50 },
  tramerRecordTry: { min: 0, max: 100_000_000 },
  partComment: { max: 300 },
  damageSummary: { max: 1000 },
  catalogBrandName: { min: 1, max: 80 },
  catalogModelName: { min: 1, max: 80 },
  catalogTrimName: { min: 1, max: 100 },
  rejectionReason: { min: 1, max: 1000 },
  searchQuery: { max: 100 },
  adminSearchQuery: { max: 120 },
  aiChatMessage: { min: 1, max: 1000 },
  aiChatHistoryMessage: { min: 1, max: 2500 },
  aiChatHistoryMaxItems: 10,
} as const;

// Turkey + Europe Unicode-aware patterns (\p{L}\p{M} covers TR İıĞğÜüŞşÖöÇç and EU diacritics)
export const FULL_NAME_REGEX = /^[\p{L}\p{M}](?:[\p{L}\p{M}\s'.\-]*[\p{L}\p{M}.])?$/u;
export const PHONE_REGEX = /^\+?[0-9\s().-]+$/;
export const COMPANY_NAME_REGEX = /^[\p{L}\p{M}\p{N}\s&.,'()\-/+]+$/u;
export const LOCATION_NAME_REGEX = /^[\p{L}\p{M}\s'.\-/()]+$/u;
export const ADDRESS_REGEX = /^[\p{L}\p{M}\p{N}\s.,'/#:\-()]+$/u;
export const COLOR_REGEX = /^[\p{L}\p{M}\s\-/()]+$/u;
export const TAX_NUMBER_REGEX = /^[A-Za-z0-9]+$/;
