import {
  BodyType,
  FuelType,
  LanguagePreference,
  ListingStatus,
  PaymentStatus,
  PaymentType,
  SubscriptionStatus,
  Transmission,
  UserRole,
} from "@repo/shared";
import { getDictionary, interpolate } from "@/lib/i18n";

export function formatPrice(price: number, currency = "TRY"): string {
  try {
    return new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(price);
  } catch {
    return `${price.toLocaleString("tr-TR")} ${currency}`;
  }
}

export function formatMileage(mileage: number): string {
  return `${new Intl.NumberFormat("tr-TR").format(mileage)} km`;
}

export function formatDate(
  isoDate: string,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  const locale = language === LanguagePreference.TR ? "tr-TR" : "en-US";
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(isoDate));
}

export function formatRemainingDays(
  isoDate: string,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  const dict = getDictionary(language);
  const diffMs = new Date(isoDate).getTime() - Date.now();
  if (diffMs <= 0) return dict.common.expired;
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  if (days === 1) return dict.common.dayLeft;
  return interpolate(dict.common.daysLeft, { count: days });
}

export function getFuelTypeLabel(
  fuelType: FuelType,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.fuelType[fuelType];
}

export function getTransmissionLabel(
  transmission: Transmission,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.transmission[transmission];
}

export function getBodyTypeLabel(
  bodyType: BodyType,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.bodyType[bodyType];
}

export function getListingStatusLabel(
  status: ListingStatus,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.listingStatus[status];
}

export function getSubscriptionStatusLabel(
  status: SubscriptionStatus,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.subscriptionStatus[status];
}

export function getPaymentTypeLabel(
  type: PaymentType,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.paymentType[type];
}

export function getPaymentStatusLabel(
  status: PaymentStatus,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.paymentStatus[status];
}

export function getUserRoleLabel(
  role: UserRole,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.userRole[role];
}

export const FUEL_TYPE_LABELS: Record<FuelType, string> = {
  [FuelType.GASOLINE]: "Gasoline",
  [FuelType.DIESEL]: "Diesel",
  [FuelType.HYBRID]: "Hybrid",
  [FuelType.ELECTRIC]: "Electric",
  [FuelType.LPG]: "LPG",
};

export const TRANSMISSION_LABELS: Record<Transmission, string> = {
  [Transmission.AUTOMATIC]: "Automatic",
  [Transmission.SEMI_AUTOMATIC]: "Semi-Automatic",
  [Transmission.MANUAL]: "Manual",
};

export const BODY_TYPE_LABELS: Record<BodyType, string> = {
  [BodyType.SEDAN]: "Sedan",
  [BodyType.HATCHBACK]: "Hatchback",
  [BodyType.SUV]: "SUV",
  [BodyType.COUPE]: "Coupe",
  [BodyType.STATION_WAGON]: "Station Wagon",
  [BodyType.PICKUP]: "Pickup",
};

export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  [ListingStatus.DRAFT]: "Draft",
  [ListingStatus.PENDING]: "Pending Review",
  [ListingStatus.PUBLISHED]: "Published",
  [ListingStatus.SOLD]: "Sold",
  [ListingStatus.EXPIRED]: "Expired",
};

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  [SubscriptionStatus.NONE]: "Free Tier",
  [SubscriptionStatus.ACTIVE]: "Pro Active",
  [SubscriptionStatus.PAST_DUE]: "Payment Failed",
  [SubscriptionStatus.CANCELED]: "Canceled",
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  [PaymentType.LISTING_BOOST]: "7-Day Listing Boost",
  [PaymentType.LISTING_PUBLISH]: "Listing Publishing Fee",
  [PaymentType.LISTING_PUBLISH_AND_BOOST]: "Publish + 7-Day Boost",
  [PaymentType.DEALER_SUBSCRIPTION]: "Dealer Pro Subscription",
  [PaymentType.INDIVIDUAL_SUBSCRIPTION]: "Individual Pro Subscription",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  [PaymentStatus.PENDING]: "Pending",
  [PaymentStatus.SUCCEEDED]: "Succeeded",
  [PaymentStatus.FAILED]: "Failed",
  [PaymentStatus.REFUNDED]: "Refunded",
};

export interface FeatureOption {
  key: string;
  label: string;
  category: "Safety & Assist" | "Comfort & Interior" | "Tech & Multimedia";
  categoryLabel?: string;
}

export const VEHICLE_FEATURE_OPTIONS: FeatureOption[] = [
  { key: "laneAssist", label: "Lane Keep Assist", category: "Safety & Assist" },
  {
    key: "adaptiveCruiseControl",
    label: "Adaptive Cruise Control",
    category: "Safety & Assist",
  },
  {
    key: "blindSpotMonitor",
    label: "Blind Spot Monitor",
    category: "Safety & Assist",
  },
  {
    key: "parkingCamera360",
    label: "360° Parking Camera",
    category: "Safety & Assist",
  },
  {
    key: "rearCamera",
    label: "Rear View Camera",
    category: "Safety & Assist",
  },
  {
    key: "rearParkingSensors",
    label: "Rear Parking Sensors",
    category: "Safety & Assist",
  },
  {
    key: "matrixLedHeadlights",
    label: "Matrix LED Headlights",
    category: "Safety & Assist",
  },
  { key: "sunroof", label: "Sunroof", category: "Comfort & Interior" },
  {
    key: "panoramicRoof",
    label: "Panoramic Glass Roof",
    category: "Comfort & Interior",
  },
  {
    key: "heatedSeats",
    label: "Heated Front Seats",
    category: "Comfort & Interior",
  },
  {
    key: "heatedSteeringWheel",
    label: "Heated Steering Wheel",
    category: "Comfort & Interior",
  },
  {
    key: "leatherInterior",
    label: "Leather Interior",
    category: "Comfort & Interior",
  },
  {
    key: "memorySeats",
    label: "Memory Seats",
    category: "Comfort & Interior",
  },
  {
    key: "softCloseDoors",
    label: "Soft-Close Doors",
    category: "Comfort & Interior",
  },
  {
    key: "powerTailgate",
    label: "Power Tailgate",
    category: "Comfort & Interior",
  },
  {
    key: "threeZoneClimate",
    label: "3-Zone Climate Control",
    category: "Comfort & Interior",
  },
  {
    key: "keylessEntry",
    label: "Keyless Entry & Go",
    category: "Comfort & Interior",
  },
  {
    key: "appleCarPlay",
    label: "Apple CarPlay",
    category: "Tech & Multimedia",
  },
  {
    key: "digitalCockpit",
    label: "Digital Cockpit",
    category: "Tech & Multimedia",
  },
  {
    key: "headUpDisplay",
    label: "Head-Up Display",
    category: "Tech & Multimedia",
  },
  {
    key: "harmanKardonAudio",
    label: "Harman Kardon Audio",
    category: "Tech & Multimedia",
  },
  {
    key: "burmesterAudio",
    label: "Burmester Surround Audio",
    category: "Tech & Multimedia",
  },
  {
    key: "wirelessCharging",
    label: "Wireless Charging",
    category: "Tech & Multimedia",
  },
  { key: "bluetooth", label: "Bluetooth", category: "Tech & Multimedia" },
  {
    key: "cruiseControl",
    label: "Cruise Control",
    category: "Tech & Multimedia",
  },
  { key: "startStop", label: "Start / Stop", category: "Tech & Multimedia" },
];

const FEATURE_BY_KEY = new Map(
  VEHICLE_FEATURE_OPTIONS.map((option) => [option.key, option]),
);

export function getFeatureCategoryLabel(
  category: FeatureOption["category"],
  language: LanguagePreference = LanguagePreference.EN,
): string {
  return getDictionary(language).enums.featureCategory[category];
}

export function getVehicleFeatureOptions(
  language: LanguagePreference = LanguagePreference.EN,
): FeatureOption[] {
  const dict = getDictionary(language);
  const featureLabels = dict.enums.feature as Record<string, string>;
  return VEHICLE_FEATURE_OPTIONS.map((opt) => ({
    ...opt,
    label: featureLabels[opt.key] ?? opt.label,
    categoryLabel: dict.enums.featureCategory[opt.category],
  }));
}

export function getFeatureOption(
  key: string,
  language: LanguagePreference = LanguagePreference.EN,
): FeatureOption {
  const base = formatFeatureLabel(key);
  const dict = getDictionary(language);
  const featureLabels = dict.enums.feature as Record<string, string>;
  return {
    ...base,
    label: featureLabels[base.key] ?? base.label,
    categoryLabel: dict.enums.featureCategory[base.category],
  };
}

export function formatFeatureLabel(key: string): FeatureOption {
  const matched = FEATURE_BY_KEY.get(key);
  if (matched) {
    return matched;
  }

  const label = key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (char) => char.toUpperCase())
    .trim();

  return {
    key,
    label,
    category: "Tech & Multimedia",
  };
}
