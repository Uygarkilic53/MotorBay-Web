"use client";

import Image from "next/image";
import {
  LanguagePreference,
  ListingStatus,
  PaymentStatus,
  SubscriptionStatus,
  UserRole,
} from "@repo/shared";
import {
  getListingStatusLabel,
  getPaymentStatusLabel,
  getSubscriptionStatusLabel,
  getUserRoleLabel,
} from "@/lib/format";
import { getDictionary, interpolate } from "@/lib/i18n";
import { useI18n } from "@/providers/auth-provider";

const CONFIGURED_IMAGE_HOSTS = new Set(["res.cloudinary.com", "images.unsplash.com"]);

export function isConfiguredImageHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    return CONFIGURED_IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function AdminThumbnail({
  src,
  alt,
  className = "h-12 w-16",
  fallbackLabel = "No photo",
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}) {
  if (!src) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-[10px] font-medium text-[#64748B] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8] ${className}`}
      >
        {fallbackLabel}
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#0B1120] ${className}`}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes="96px"
        unoptimized={!isConfiguredImageHost(src)}
        className="object-cover"
      />
    </div>
  );
}

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const { language } = useI18n();
  const styles: Record<ListingStatus, string> = {
    [ListingStatus.PUBLISHED]:
      "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
    [ListingStatus.PENDING]:
      "bg-[#F59E0B]/15 text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]",
    [ListingStatus.DRAFT]:
      "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]",
    [ListingStatus.SOLD]:
      "bg-[#2563EB]/15 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]",
    [ListingStatus.EXPIRED]:
      "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
  };

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles[status]}`}
    >
      {getListingStatusLabel(status, language)}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const { language } = useI18n();
  const styles: Record<UserRole, string> = {
    [UserRole.ADMIN]:
      "bg-[#2563EB]/15 text-[#1D4ED8] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]",
    [UserRole.DEALER]:
      "bg-[#10B981]/15 text-[#047857] dark:bg-[#10B981]/20 dark:text-[#34D399]",
    [UserRole.INDIVIDUAL]:
      "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]",
  };

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles[role]}`}
    >
      {getUserRoleLabel(role, language)}
    </span>
  );
}

export function SubscriptionBadge({ status }: { status: SubscriptionStatus }) {
  const { language } = useI18n();
  const styles: Record<SubscriptionStatus, string> = {
    [SubscriptionStatus.ACTIVE]:
      "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
    [SubscriptionStatus.PAST_DUE]:
      "bg-[#F59E0B]/15 text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]",
    [SubscriptionStatus.CANCELED]:
      "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
    [SubscriptionStatus.NONE]:
      "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]",
  };

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles[status]}`}
    >
      {getSubscriptionStatusLabel(status, language)}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const { language } = useI18n();
  const styles: Record<PaymentStatus, string> = {
    [PaymentStatus.SUCCEEDED]:
      "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
    [PaymentStatus.PENDING]:
      "bg-[#F59E0B]/15 text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]",
    [PaymentStatus.FAILED]:
      "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
    [PaymentStatus.REFUNDED]:
      "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]",
  };

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles[status]}`}
    >
      {getPaymentStatusLabel(status, language)}
    </span>
  );
}

export function AuditActionBadge({ action }: { action: string }) {
  let colorClass =
    "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]";

  if (
    action === "LISTING_APPROVED" ||
    action === "DEALER_VERIFIED" ||
    action === "USER_REACTIVATED"
  ) {
    colorClass =
      "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]";
  } else if (
    action === "LISTING_REJECTED" ||
    action === "LISTING_DELETED" ||
    action === "DEALER_UNVERIFIED" ||
    action === "USER_SUSPENDED" ||
    action === "CATALOG_DELETED"
  ) {
    colorClass =
      "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400";
  } else if (action === "LISTING_FEATURED_TOGGLED") {
    colorClass =
      "bg-[#F59E0B]/15 text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]";
  } else if (
    action === "USER_ROLE_UPDATED" ||
    action === "CATALOG_CREATED" ||
    action === "CATALOG_UPDATED" ||
    action === "CATALOG_IMPORTED"
  ) {
    colorClass =
      "bg-[#2563EB]/15 text-[#1D4ED8] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]";
  }

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide ${colorClass}`}
    >
      {action}
    </span>
  );
}

export function formatRelativeTime(
  isoDate: string,
  language: LanguagePreference = LanguagePreference.EN,
): string {
  const dict = getDictionary(language);
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return dict.common.justNow;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return interpolate(dict.common.minutesAgo, { count: diffMin });
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return interpolate(dict.common.hoursAgo, { count: diffHr });
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return interpolate(dict.common.daysAgo, { count: diffDays });
  return new Intl.DateTimeFormat(
    language === LanguagePreference.TR ? "tr-TR" : "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    },
  ).format(new Date(isoDate));
}

