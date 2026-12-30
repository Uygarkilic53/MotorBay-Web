"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NotificationType, type NotificationDto } from "@repo/shared";
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatRelativeTime } from "@/components/admin/admin-badges";
import { LoadingSpinner } from "@/components/loading-spinner";
import { useI18n } from "@/providers/auth-provider";
import { useNotifications } from "@/providers/notifications-provider";

function getNotificationIconMeta(type: NotificationType) {
  switch (type) {
    case NotificationType.LISTING_APPROVED:
      return {
        icon: CheckCircle2,
        container:
          "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
      };
    case NotificationType.LISTING_REJECTED:
      return {
        icon: AlertTriangle,
        container:
          "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
      };
    case NotificationType.LISTING_DELETED:
      return {
        icon: Trash2,
        container:
          "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
      };
    case NotificationType.LISTING_CANCELLED:
      return {
        icon: RotateCcw,
        container:
          "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      };
    case NotificationType.LISTING_EXPIRED:
      return {
        icon: Clock,
        container:
          "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
      };
    case NotificationType.LISTING_BOOST_EXPIRED:
      return {
        icon: Sparkles,
        container:
          "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
      };
    case NotificationType.LISTING_BOOSTED:
      return {
        icon: Sparkles,
        container:
          "bg-[#F59E0B]/20 text-[#B45309] dark:bg-[#F59E0B]/25 dark:text-[#FBBF24]",
      };
    case NotificationType.SUBSCRIPTION_RENEWED:
      return {
        icon: CreditCard,
        container:
          "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
      };
    case NotificationType.SUBSCRIPTION_RENEWAL_REMINDER:
      return {
        icon: Clock,
        container:
          "bg-[#2563EB]/15 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]",
      };
    case NotificationType.SUBSCRIPTION_CANCELLED:
    case NotificationType.SUBSCRIPTION_EXPIRED:
      return {
        icon: RotateCcw,
        container:
          "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      };
    case NotificationType.SUBSCRIPTION_PAYMENT_FAILED:
      return {
        icon: AlertTriangle,
        container:
          "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
      };
    case NotificationType.DEALER_UPGRADED:
      return {
        icon: Building2,
        container:
          "bg-[#2563EB]/15 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]",
      };
    case NotificationType.DEALER_APPROVED:
      return {
        icon: CheckCircle2,
        container:
          "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
      };
    case NotificationType.DEALER_REJECTED:
    case NotificationType.DEALER_VERIFICATION_REVOKED:
      return {
        icon: AlertTriangle,
        container:
          "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
      };
    case NotificationType.LISTING_SUBMITTED:
    default:
      return {
        icon: Clock,
        container:
          "bg-[#2563EB]/15 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]",
      };
  }
}

export function NotificationBell() {
  const router = useRouter();
  const { language, dict, fmt } = useI18n();
  const {
    recentNotifications,
    unreadCount,
    isLoading,
    refreshRecent,
    markAsRead,
    markAllAsRead,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  function handleToggle() {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        void refreshRecent();
      }
      return next;
    });
  }

  async function handleItemClick(item: NotificationDto) {
    if (!item.isRead) {
      await markAsRead(item.id);
    }
    setOpen(false);
    router.push(`/dashboard?tab=notifications&notificationId=${item.id}`);
  }

  const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="notification-bell"
        aria-label={
          unreadCount > 0
            ? fmt(dict.notifications.unreadAria, { count: unreadCount })
            : dict.notifications.title
        }
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={handleToggle}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#334155] transition hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:hover:border-[#475569] dark:hover:text-white"
      >
        <Bell className="h-4.5 w-4.5" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -top-1.5 -right-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 py-0.5 text-[10px] font-bold leading-none tabular-nums text-white shadow-xs"
          >
            {badgeText}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-20"
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            aria-label={dict.notifications.title}
            className="mb-nav-sheet-enter fixed inset-x-3 top-[4.5rem] z-30 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 sm:max-w-[calc(100vw-5rem)] dark:border-[#334155] dark:bg-[#1E293B]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3 dark:border-[#334155]">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-[#0F172A] dark:text-white">
                  {dict.notifications.title}
                </h3>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#2563EB]/15 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#2563EB] dark:bg-[#2563EB]/25 dark:text-[#93C5FD]">
                    {unreadCount}
                  </span>
                )}
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllAsRead()}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#2563EB] transition hover:bg-[#EFF6FF] dark:text-[#60A5FA] dark:hover:bg-[#334155]"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {dict.notifications.markAllRead}
                </button>
              )}
            </div>

            <div className="max-h-[400px] overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#334155]">
              {isLoading && recentNotifications.length === 0 ? (
                <LoadingSpinner
                  variant="section"
                  size="sm"
                  label={dict.notifications.loading}
                  className="py-10"
                />
              ) : recentNotifications.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <Bell className="mx-auto h-7 w-7 text-[#94A3B8]" />
                  <p className="mt-2 text-sm font-semibold text-[#0F172A] dark:text-white">
                    {dict.notifications.emptyTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {dict.notifications.emptyDesc}
                  </p>
                </div>
              ) : (
                recentNotifications.map((item) => {
                  const meta = getNotificationIconMeta(item.type);
                  const Icon = meta.icon;
                  const rejectionReason =
                    typeof item.metadata?.rejectionReason === "string"
                      ? item.metadata.rejectionReason
                      : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => void handleItemClick(item)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#F8FAFC] dark:hover:bg-[#0B1120]/60 ${
                        item.isRead
                          ? "opacity-80"
                          : "bg-[#EFF6FF]/50 dark:bg-[#2563EB]/5"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.container}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                            {item.title}
                          </p>
                          {!item.isRead && (
                            <span
                              aria-hidden="true"
                              className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2563EB]"
                            />
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-[#475569] dark:text-[#CBD5E1]">
                          {item.message}
                        </p>
                        {(item.type === NotificationType.LISTING_REJECTED ||
                          item.type === NotificationType.DEALER_REJECTED) &&
                          rejectionReason && (
                            <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                              &ldquo;{rejectionReason}&rdquo;
                            </p>
                          )}
                        <p className="mt-1 text-[10px] font-medium tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                          {formatRelativeTime(item.createdAt, language)}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-center dark:border-[#334155] dark:bg-[#0B1120]">
              <Link
                href="/dashboard?tab=notifications"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                {dict.notifications.viewAll}
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
