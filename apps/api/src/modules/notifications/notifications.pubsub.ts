import type { NotificationSseEvent } from "@repo/shared";
import type { Redis } from "ioredis";
import { createRedisSubscriber, redis } from "../../config/redis.js";

export type NotificationEventListener = (event: NotificationSseEvent) => void;

const CHANNEL_PREFIX = "notifications:user:";

const userListeners = new Map<string, Set<NotificationEventListener>>();
let subscriber: Redis | null = null;
let subscriberConnectPromise: Promise<Redis | null> | null = null;

function channelForUser(userId: string): string {
  return `${CHANNEL_PREFIX}${userId}`;
}

function fanOutLocal(userId: string, event: NotificationSseEvent): void {
  const listeners = userListeners.get(userId);
  if (!listeners || listeners.size === 0) {
    return;
  }

  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore individual broken SSE client writes; req.close cleans them up.
    }
  }
}

async function ensureSubscriber(): Promise<Redis | null> {
  if (subscriber && subscriber.status === "ready") {
    return subscriber;
  }

  if (subscriberConnectPromise) {
    return subscriberConnectPromise;
  }

  subscriberConnectPromise = (async () => {
    try {
      if (!subscriber) {
        const sub = createRedisSubscriber();
        sub.on("message", (channel: string, raw: string) => {
          if (!channel.startsWith(CHANNEL_PREFIX)) {
            return;
          }
          const userId = channel.slice(CHANNEL_PREFIX.length);
          try {
            const parsed = JSON.parse(raw) as NotificationSseEvent;
            fanOutLocal(userId, parsed);
          } catch {
            // Ignore malformed Pub/Sub payloads
          }
        });
        subscriber = sub;
      }

      if (subscriber.status === "wait") {
        await subscriber.connect();
      }
      return subscriber;
    } catch {
      return null;
    } finally {
      subscriberConnectPromise = null;
    }
  })();

  return subscriberConnectPromise;
}

export async function subscribeUserNotifications(
  userId: string,
  listener: NotificationEventListener,
): Promise<void> {
  let listeners = userListeners.get(userId);
  const isFirst = !listeners || listeners.size === 0;

  if (!listeners) {
    listeners = new Set<NotificationEventListener>();
    userListeners.set(userId, listeners);
  }
  listeners.add(listener);

  if (isFirst) {
    const sub = await ensureSubscriber();
    if (sub) {
      try {
        await sub.subscribe(channelForUser(userId));
      } catch {
        // Fail open: local fallback still delivers single-instance events.
      }
    }
  }
}

export async function unsubscribeUserNotifications(
  userId: string,
  listener: NotificationEventListener,
): Promise<void> {
  const listeners = userListeners.get(userId);
  if (!listeners) {
    return;
  }

  listeners.delete(listener);
  if (listeners.size === 0) {
    userListeners.delete(userId);
    if (subscriber && subscriber.status === "ready") {
      try {
        await subscriber.unsubscribe(channelForUser(userId));
      } catch {
        // Ignore unsubscribe failures on teardown
      }
    }
  }
}

export async function publishNotificationEvent(
  userId: string,
  event: NotificationSseEvent,
): Promise<void> {
  const channel = channelForUser(userId);
  try {
    if (redis.status !== "ready") {
      fanOutLocal(userId, event);
      return;
    }
    const receiverCount = await redis.publish(channel, JSON.stringify(event));
    // If Redis subscriber is disconnected on this node, ensure local SSE tabs still receive it.
    if (receiverCount === 0 && userListeners.has(userId)) {
      fanOutLocal(userId, event);
    }
  } catch {
    fanOutLocal(userId, event);
  }
}

export async function shutdownNotificationPubSub(): Promise<void> {
  userListeners.clear();
  if (!subscriber) {
    return;
  }

  const sub = subscriber;
  subscriber = null;

  if (sub.status === "end") {
    return;
  }

  try {
    await sub.quit();
  } catch {
    sub.disconnect();
  }
}
