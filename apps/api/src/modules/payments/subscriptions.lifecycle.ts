import {
  SubscriptionStatus as PrismaSubscriptionStatus,
  UserRole as PrismaUserRole,
} from "@prisma/client";
import {
  DEALER_PRO_DEFAULT_PRICE_TRY,
  INDIVIDUAL_PRO_PRICE_TRY,
  NotificationType,
  SUBSCRIPTION_RENEWAL_REMINDER_DAYS,
} from "@repo/shared";
import { prisma } from "../../config/prisma.js";
import { getStripeClient, isStripeConfigured } from "../../config/stripe.js";
import {
  createNotificationInTx,
  publishCreatedNotification,
} from "../notifications/index.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_SWEEP_INTERVAL_MS = 60_000;
const UNPAID_GRACE_MS = 60 * 60 * 1000; // 1 hour grace for Stripe renewal webhook

let schedulerTimer: NodeJS.Timeout | null = null;
let globalSweepInFlight: Promise<{
  remindersSent: number;
  expiredSubscriptions: number;
}> | null = null;

function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

async function runSubscriptionSweep(options?: {
  userId?: string;
}): Promise<{ remindersSent: number; expiredSubscriptions: number }> {
  const now = new Date();
  const reminderCutoff = new Date(
    now.getTime() + SUBSCRIPTION_RENEWAL_REMINDER_DAYS * DAY_MS,
  );
  let remindersSent = 0;
  let expiredSubscriptions = 0;

  const scopeFilter = options?.userId ? { id: options.userId } : {};

  // Step A: Send 3-day pre-renewal reminder once per billing period (when auto-renew is enabled)
  const usersToRemind = await prisma.user.findMany({
    where: {
      ...scopeFilter,
      subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
      subscriptionCancelAtPeriodEnd: false,
      subscriptionEndsAt: {
        gt: now,
        lte: reminderCutoff,
      },
    },
    select: {
      id: true,
      role: true,
      subscriptionEndsAt: true,
      subscriptionReminderSentFor: true,
    },
  });

  for (const user of usersToRemind) {
    if (!user.subscriptionEndsAt) continue;
    if (
      user.subscriptionReminderSentFor &&
      user.subscriptionReminderSentFor.getTime() ===
        user.subscriptionEndsAt.getTime()
    ) {
      continue;
    }

    const planName =
      user.role === PrismaUserRole.DEALER ? "Dealer Pro" : "Individual Pro";
    const priceHint =
      user.role === PrismaUserRole.DEALER
        ? ` (₺${DEALER_PRO_DEFAULT_PRICE_TRY.toLocaleString("tr-TR")} TRY)`
        : ` (₺${INDIVIDUAL_PRO_PRICE_TRY.toLocaleString("tr-TR")} TRY)`;
    const renewDateLabel = formatShortDate(user.subscriptionEndsAt);

    const notification = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: user.id,
          subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
          subscriptionCancelAtPeriodEnd: false,
          subscriptionEndsAt: user.subscriptionEndsAt,
          OR: [
            { subscriptionReminderSentFor: null },
            { subscriptionReminderSentFor: { not: user.subscriptionEndsAt } },
          ],
        },
        data: {
          subscriptionReminderSentFor: user.subscriptionEndsAt,
        },
      });

      if (updated.count !== 1) {
        return null;
      }

      remindersSent += 1;

      return createNotificationInTx(tx, {
        userId: user.id,
        type: NotificationType.SUBSCRIPTION_RENEWAL_REMINDER,
        title: `${planName} renews on ${renewDateLabel}`,
        message: `Your ${planName} monthly subscription${priceHint} will automatically renew on ${renewDateLabel}. You can cancel auto-renewal anytime in Subscription & Billing before then.`,
        actionUrl: "/dashboard?tab=billing",
        metadata: {
          plan: planName,
          renewsAt: user.subscriptionEndsAt!.toISOString(),
        },
      });
    });

    if (notification) {
      void publishCreatedNotification(user.id, notification);
    }
  }

  // Step B: Expire subscriptions whose paid period has ended
  const usersExpired = await prisma.user.findMany({
    where: {
      ...scopeFilter,
      subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
      subscriptionEndsAt: { lte: now },
    },
    select: {
      id: true,
      role: true,
      stripeSubscriptionId: true,
      subscriptionEndsAt: true,
      subscriptionCancelAtPeriodEnd: true,
    },
  });

  for (const user of usersExpired) {
    if (!user.subscriptionEndsAt) continue;

    // If auto-renew was NOT cancelled, check if we're still within webhook grace window
    if (
      !user.subscriptionCancelAtPeriodEnd &&
      now.getTime() - user.subscriptionEndsAt.getTime() < UNPAID_GRACE_MS
    ) {
      // If we have a real Stripe subscription ID, check Stripe live status immediately
      if (
        user.stripeSubscriptionId &&
        user.stripeSubscriptionId.startsWith("sub_") &&
        !user.stripeSubscriptionId.startsWith("sub_seed_") &&
        isStripeConfigured()
      ) {
        try {
          const stripe = getStripeClient();
          const sub = await stripe.subscriptions.retrieve(
            user.stripeSubscriptionId,
          );
          const periodEndUnix = sub.items?.data?.[0]?.current_period_end;
          if (
            sub.status === "active" &&
            periodEndUnix &&
            periodEndUnix * 1000 > now.getTime()
          ) {
            const nextEndsAt = new Date(periodEndUnix * 1000);
            await prisma.$transaction([
              prisma.user.update({
                where: { id: user.id },
                data: {
                  subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
                  subscriptionEndsAt: nextEndsAt,
                  subscriptionCancelAtPeriodEnd: Boolean(
                    sub.cancel_at_period_end,
                  ),
                  subscriptionReminderSentFor: null,
                },
              }),
              prisma.dealerProfile.updateMany({
                where: { userId: user.id },
                data: {
                  subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
                  subscriptionEndsAt: nextEndsAt,
                },
              }),
            ]);
            continue;
          }
          if (
            sub.status !== "canceled" &&
            sub.status !== "unpaid" &&
            sub.status !== "past_due" &&
            sub.status !== "incomplete_expired"
          ) {
            continue;
          }
        } catch {
          continue;
        }
      } else {
        continue;
      }
    }

    const nextStatus = user.subscriptionCancelAtPeriodEnd
      ? PrismaSubscriptionStatus.CANCELED
      : PrismaSubscriptionStatus.PAST_DUE;
    const planName =
      user.role === PrismaUserRole.DEALER ? "Dealer Pro" : "Individual Pro";

    const notification = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: user.id,
          subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
          subscriptionEndsAt: { lte: now },
        },
        data: {
          subscriptionStatus: nextStatus,
          stripeSubscriptionId: null,
          subscriptionCancelAtPeriodEnd: false,
        },
      });

      if (updated.count !== 1) {
        return null;
      }

      await tx.dealerProfile.updateMany({
        where: { userId: user.id },
        data: {
          subscriptionStatus: nextStatus,
        },
      });

      expiredSubscriptions += 1;

      return createNotificationInTx(tx, {
        userId: user.id,
        type:
          nextStatus === PrismaSubscriptionStatus.CANCELED
            ? NotificationType.SUBSCRIPTION_EXPIRED
            : NotificationType.SUBSCRIPTION_PAYMENT_FAILED,
        title:
          nextStatus === PrismaSubscriptionStatus.CANCELED
            ? `${planName} subscription ended`
            : `${planName} was not renewed`,
        message:
          nextStatus === PrismaSubscriptionStatus.CANCELED
            ? `Your ${planName} billing period has ended. Existing published adverts stay live for their remaining window; new submissions use standard pricing until you resubscribe.`
            : `Your ${planName} subscription could not be renewed and has been deactivated. Update your payment method in Billing to subscribe again.`,
        actionUrl: "/dashboard?tab=billing",
        metadata: {
          plan: planName,
          status: nextStatus,
        },
      });
    });

    if (notification) {
      void publishCreatedNotification(user.id, notification);
    }
  }

  return { remindersSent, expiredSubscriptions };
}

export async function syncSubscriptionLifecycle(options?: {
  userId?: string;
}): Promise<{ remindersSent: number; expiredSubscriptions: number }> {
  if (options?.userId) {
    return runSubscriptionSweep(options);
  }

  if (!globalSweepInFlight) {
    globalSweepInFlight = runSubscriptionSweep().finally(() => {
      globalSweepInFlight = null;
    });
  }

  return globalSweepInFlight;
}

export function startSubscriptionLifecycleScheduler(
  intervalMs = DEFAULT_SWEEP_INTERVAL_MS,
): void {
  if (schedulerTimer) return;

  void syncSubscriptionLifecycle().catch((error: unknown) => {
    console.error("[subscriptions-lifecycle] Initial sweep failed:", error);
  });

  schedulerTimer = setInterval(() => {
    void syncSubscriptionLifecycle()
      .then((result) => {
        if (result.remindersSent > 0 || result.expiredSubscriptions > 0) {
          console.log("[subscriptions-lifecycle] Sweep completed:", result);
        }
      })
      .catch((error: unknown) => {
        console.error("[subscriptions-lifecycle] Scheduled sweep failed:", error);
      });
  }, intervalMs);
}

export function stopSubscriptionLifecycleScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
