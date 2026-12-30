"use client";

import { useEffect } from "react";
import { NotificationType, type NotificationDto } from "@repo/shared";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { formatRelativeTime } from "@/components/admin/admin-badges";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/providers/auth-provider";

function getNotificationMeta(type: NotificationType) {
  switch (type) {
    case NotificationType.LISTING_APPROVED:
      return {
        label: "Listing Approved",
        icon: CheckCircle2,
        container:
          "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
      };
    case NotificationType.LISTING_REJECTED:
      return {
        label: "Changes Requested",
        icon: AlertTriangle,
        container:
          "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
      };
    case NotificationType.LISTING_DELETED:
      return {
        label: "Listing Removed",
        icon: Trash2,
        container:
          "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
      };
    case NotificationType.LISTING_CANCELLED:
      return {
        label: "Submission Cancelled",
        icon: RotateCcw,
        container:
          "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      };
    case NotificationType.LISTING_EXPIRED:
      return {
        label: "Advert Expired",
        icon: Clock,
        container:
          "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
      };
    case NotificationType.LISTING_BOOST_EXPIRED:
      return {
        label: "Boost Ended",
        icon: Sparkles,
        container:
          "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
      };
    case NotificationType.LISTING_BOOSTED:
      return {
        label: "Featured Boost Active",
        icon: Sparkles,
        container:
          "bg-[#F59E0B]/20 text-[#B45309] dark:bg-[#F59E0B]/25 dark:text-[#FBBF24]",
      };
    case NotificationType.SUBSCRIPTION_RENEWED:
      return {
        label: "Subscription Active",
        icon: CreditCard,
        container:
          "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
      };
    case NotificationType.SUBSCRIPTION_RENEWAL_REMINDER:
      return {
        label: "Renewal Reminder",
        icon: Clock,
        container:
          "bg-[#2563EB]/15 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]",
      };
    case NotificationType.SUBSCRIPTION_CANCELLED:
    case NotificationType.SUBSCRIPTION_EXPIRED:
      return {
        label: "Subscription Update",
        icon: RotateCcw,
        container:
          "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      };
    case NotificationType.SUBSCRIPTION_PAYMENT_FAILED:
      return {
        label: "Payment Failed",
        icon: AlertTriangle,
        container:
          "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
      };
    case NotificationType.DEALER_UPGRADED:
      return {
        label: "Dealership Application",
        icon: Building2,
        container:
          "bg-[#2563EB]/15 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]",
      };
    case NotificationType.DEALER_APPROVED:
      return {
        label: "Dealership Approved",
        icon: CheckCircle2,
        container:
          "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
      };
    case NotificationType.DEALER_REJECTED:
      return {
        label: "Application Rejected",
        icon: AlertTriangle,
        container:
          "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
      };
    case NotificationType.DEALER_VERIFICATION_REVOKED:
      return {
        label: "Verification Revoked",
        icon: AlertTriangle,
        container:
          "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
      };
    case NotificationType.LISTING_SUBMITTED:
    default:
      return {
        label: "Listing Submitted",
        icon: Clock,
        container:
          "bg-[#2563EB]/15 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]",
      };
  }
}

function getActionLabel(actionUrl: string): string {
  if (actionUrl.includes("editApplication=1"))
    return "Edit & Resubmit Application";
  if (actionUrl.includes("&edit=")) return "Edit & Resubmit Listing";
  if (actionUrl.startsWith("/listings/")) return "View Listing";
  if (actionUrl.startsWith("/dealerships/my")) return "Go to My Dealership";
  if (actionUrl.startsWith("/dealerships")) return "View Dealerships";
  if (actionUrl.includes("tab=billing")) return "Open Billing";
  if (actionUrl.includes("tab=listings")) return "View My Listings";
  return "Go to Related Page";
}

function formatFullTimestamp(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

interface NotificationDetailModalProps {
  notification: NotificationDto | null;
  onClose: () => void;
  onNavigate: (notification: NotificationDto) => void;
  onDelete: (id: string) => Promise<void>;
}

export function NotificationDetailModal({
  notification,
  onClose,
  onNavigate,
  onDelete,
}: NotificationDetailModalProps) {
  const { language, dict } = useI18n();
  useEffect(() => {
    if (!notification) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [notification, onClose]);

  if (!notification) {
    return null;
  }

  const meta = getNotificationMeta(notification.type);
  const Icon = meta.icon;
  const md = notification.metadata ?? {};

  const rejectionReason =
    typeof md.rejectionReason === "string"
      ? md.rejectionReason
      : typeof md.reason === "string"
        ? md.reason
        : null;
  const listingTitle =
    typeof md.listingTitle === "string" ? md.listingTitle : null;
  const refundAmount =
    typeof md.refundedAmount === "number"
      ? md.refundedAmount
      : typeof md.proratedRefundTry === "number"
        ? md.proratedRefundTry
        : null;
  const dateInfo =
    typeof md.renewsAt === "string"
      ? { label: "Renewal Date", value: formatDate(md.renewsAt, language) }
      : typeof md.endsAt === "string"
        ? { label: "Period Ends", value: formatDate(md.endsAt, language) }
        : typeof md.expiresAt === "string"
          ? { label: "Expires", value: formatDate(md.expiresAt, language) }
          : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dict.notifications.detailTitle}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4 dark:border-[#334155]">
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.container}`}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <span className="inline-flex rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:bg-[#0B1120] dark:text-[#CBD5E1]">
                {meta.label}
              </span>
              <h2 className="mt-1 font-display text-lg font-bold text-[#0F172A] dark:text-white">
                {notification.title}
              </h2>
              <p className="mt-0.5 text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                {formatFullTimestamp(
                  notification.createdAt,
                  language === "TR" ? "tr-TR" : "en-US",
                )}{" "}
                · {formatRelativeTime(notification.createdAt, language)}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label={dict.notifications.close}
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
            {notification.message}
          </p>

          {rejectionReason && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs dark:border-amber-900/60 dark:bg-amber-950/30">
              <p className="font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                {dict.notifications.reasonLabel}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm text-amber-900 dark:text-amber-100">
                {rejectionReason}
              </p>
            </div>
          )}

          {refundAmount !== null && (
            <div className="flex items-center justify-between rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-3 text-xs">
              <span className="font-semibold text-[#047857] dark:text-[#6EE7B7]">
                Automatic Refund Issued
              </span>
              <span className="font-display text-sm font-extrabold tabular-nums text-[#059669] dark:text-[#34D399]">
                ₺{refundAmount.toLocaleString("tr-TR")} TRY
              </span>
            </div>
          )}

          {(listingTitle || dateInfo) && (
            <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs dark:border-[#334155] dark:bg-[#0B1120]">
              {listingTitle && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    Vehicle
                  </span>
                  <span className="truncate font-semibold text-[#0F172A] dark:text-white">
                    {listingTitle}
                  </span>
                </div>
              )}
              {dateInfo && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {dateInfo.label}
                  </span>
                  <span className="font-semibold tabular-nums text-[#0F172A] dark:text-white">
                    {dateInfo.value}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3.5 dark:border-[#334155] dark:bg-[#0B1120]">
          <button
            type="button"
            onClick={async () => {
              await onDelete(notification.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
            >
              Close
            </button>

            {notification.actionUrl && (
              <button
                type="button"
                onClick={() => onNavigate(notification)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
              >
                {getActionLabel(notification.actionUrl)}
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
