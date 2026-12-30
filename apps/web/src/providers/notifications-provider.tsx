"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  NotificationType,
  type NotificationDto,
  type NotificationSseEvent,
} from "@repo/shared";
import { API_BASE_URL, notificationsApi, refreshAuthSession } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import { notify } from "@/lib/toast";
import { useAuth } from "@/providers/auth-provider";

const MAX_RECENT_ITEMS = 10;
const INITIAL_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;

interface NotificationsContextValue {
  recentNotifications: NotificationDto[];
  unreadCount: number;
  isLoading: boolean;
  isConnected: boolean;
  refreshRecent: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
  clearReadNotifications: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(
  null,
);

function dispatchNotificationEvent(event: NotificationSseEvent) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<NotificationSseEvent>("motorbay:notification", {
      detail: event,
    }),
  );
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: isAuthLoading, language, refreshUser } = useAuth();
  const [recentNotifications, setRecentNotifications] = useState<
    NotificationDto[]
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  const retryMsRef = useRef(INITIAL_RETRY_MS);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const refreshRecent = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const res = await notificationsApi.list({ page: 1, limit: MAX_RECENT_ITEMS });
      for (const item of res.items) {
        seenIdsRef.current.add(item.id);
      }
      setRecentNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // Keep prior state silently; explicit actions surface errors
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (isAuthLoading) return;

    if (!user) {
      seenIdsRef.current.clear();
      setRecentNotifications([]);
      setUnreadCount(0);
      setIsConnected(false);
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      return;
    }

    let cancelled = false;
    void refreshRecent();

    function cleanupConnection() {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      setIsConnected(false);
    }

    function connectStream() {
      if (cancelled || typeof window === "undefined") return;
      cleanupConnection();

      const es = new EventSource(`${API_BASE_URL}/api/notifications/stream`, {
        withCredentials: true,
      });
      eventSourceRef.current = es;

      es.addEventListener("connected", (evt) => {
        if (cancelled) return;
        retryMsRef.current = INITIAL_RETRY_MS;
        setIsConnected(true);
        try {
          const data = JSON.parse((evt as MessageEvent<string>).data) as {
            unreadCount?: number;
          };
          if (typeof data.unreadCount === "number") {
            setUnreadCount(data.unreadCount);
          }
        } catch {
          // Ignore malformed connected event
        }
      });

      es.addEventListener("notification", (evt) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(
            (evt as MessageEvent<string>).data,
          ) as NotificationSseEvent;
          if (payload.type !== "notification") return;
          const incoming = payload.notification;
          if (seenIdsRef.current.has(incoming.id)) {
            return;
          }
          seenIdsRef.current.add(incoming.id);

          setRecentNotifications((prev) =>
            [incoming, ...prev].slice(0, MAX_RECENT_ITEMS),
          );

          if (!incoming.isRead) {
            setUnreadCount((prev) => prev + 1);
          }

          dispatchNotificationEvent(payload);

          if (
            incoming.type === NotificationType.DEALER_APPROVED ||
            incoming.type === NotificationType.DEALER_REJECTED ||
            incoming.type === NotificationType.DEALER_VERIFICATION_REVOKED
          ) {
            void refreshUser();
          }

          if (
            incoming.type === NotificationType.LISTING_REJECTED ||
            incoming.type === NotificationType.DEALER_REJECTED ||
            incoming.type === NotificationType.DEALER_VERIFICATION_REVOKED
          ) {
            notify.warning(incoming.message, { autoClose: 6000 });
          } else if (
            incoming.type === NotificationType.LISTING_APPROVED ||
            incoming.type === NotificationType.DEALER_APPROVED
          ) {
            notify.success(incoming.message);
          } else if (incoming.type === NotificationType.LISTING_DELETED) {
            notify.error(incoming.message, { autoClose: 6000 });
          } else {
            notify.info(incoming.title);
          }
        } catch {
          // Ignore malformed notification event
        }
      });

      es.addEventListener("read", (evt) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(
            (evt as MessageEvent<string>).data,
          ) as NotificationSseEvent;
          if (payload.type !== "read") return;
          setRecentNotifications((prev) => {
            const target = prev.find((i) => i.id === payload.notificationId);
            if (target && !target.isRead) {
              setUnreadCount((c) => Math.max(0, c - 1));
            }
            return prev.map((item) =>
              item.id === payload.notificationId
                ? { ...item, isRead: true, readAt: payload.readAt }
                : item,
            );
          });
          dispatchNotificationEvent(payload);
        } catch {
          // Ignore
        }
      });

      es.addEventListener("read_all", (evt) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(
            (evt as MessageEvent<string>).data,
          ) as NotificationSseEvent;
          if (payload.type !== "read_all") return;
          setUnreadCount(0);
          setRecentNotifications((prev) =>
            prev.map((item) =>
              item.isRead
                ? item
                : { ...item, isRead: true, readAt: payload.readAt },
            ),
          );
          dispatchNotificationEvent(payload);
        } catch {
          // Ignore
        }
      });

      es.addEventListener("deleted", (evt) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(
            (evt as MessageEvent<string>).data,
          ) as NotificationSseEvent;
          if (payload.type !== "deleted") return;
          setRecentNotifications((prev) => {
            const target = prev.find((i) => i.id === payload.notificationId);
            if (target && !target.isRead) {
              setUnreadCount((c) => Math.max(0, c - 1));
            }
            return prev.filter((item) => item.id !== payload.notificationId);
          });
          dispatchNotificationEvent(payload);
        } catch {
          // Ignore
        }
      });

      es.addEventListener("cleared_read", (evt) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(
            (evt as MessageEvent<string>).data,
          ) as NotificationSseEvent;
          if (payload.type !== "cleared_read") return;
          setRecentNotifications((prev) => prev.filter((item) => !item.isRead));
          dispatchNotificationEvent(payload);
        } catch {
          // Ignore
        }
      });

      es.onerror = () => {
        if (cancelled) return;
        es.close();
        eventSourceRef.current = null;
        setIsConnected(false);

        const delay = retryMsRef.current;
        retryMsRef.current = Math.min(MAX_RETRY_MS, delay * 2);

        reconnectTimerRef.current = setTimeout(() => {
          void (async () => {
            if (cancelled) return;
            await refreshAuthSession();
            if (!cancelled) {
              connectStream();
            }
          })();
        }, delay);
      };
    }

    connectStream();

    const handleVisibilityOrOnline = () => {
      if (
        !cancelled &&
        document.visibilityState === "visible" &&
        !eventSourceRef.current
      ) {
        retryMsRef.current = INITIAL_RETRY_MS;
        connectStream();
        void refreshRecent();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrOnline);
    window.addEventListener("online", handleVisibilityOrOnline);

    return () => {
      cancelled = true;
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityOrOnline,
      );
      window.removeEventListener("online", handleVisibilityOrOnline);
      cleanupConnection();
    };
  }, [user, isAuthLoading, refreshRecent, refreshUser]);

  const markAsRead = useCallback(async (id: string) => {
    const existing = recentNotifications.find((item) => item.id === id);
    if (existing?.isRead) {
      return;
    }

    const nowIso = new Date().toISOString();
    if (existing && !existing.isRead) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
      setRecentNotifications((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, isRead: true, readAt: nowIso } : item,
        ),
      );
    }

    try {
      await notificationsApi.markRead(id);
    } catch {
      void refreshRecent();
    }
  }, [recentNotifications, refreshRecent]);

  const markAllAsRead = useCallback(async () => {
    const nowIso = new Date().toISOString();
    setUnreadCount(0);
    setRecentNotifications((prev) =>
      prev.map((item) =>
        item.isRead ? item : { ...item, isRead: true, readAt: nowIso },
      ),
    );
    try {
      await notificationsApi.markAllRead();
      notify.success(getDictionary(language).notifications.markAllReadSuccess);
    } catch {
      notify.error(getDictionary(language).notifications.markAllReadFailed);
      void refreshRecent();
    }
  }, [refreshRecent, language]);

  const removeNotification = useCallback(async (id: string) => {
    const target = recentNotifications.find((item) => item.id === id);
    setRecentNotifications((prev) => prev.filter((item) => item.id !== id));
    if (target && !target.isRead) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
    try {
      await notificationsApi.remove(id);
    } catch {
      notify.error(getDictionary(language).notifications.deleteFailed);
      void refreshRecent();
    }
  }, [recentNotifications, refreshRecent, language]);

  const clearReadNotifications = useCallback(async () => {
    setRecentNotifications((prev) => prev.filter((item) => !item.isRead));
    try {
      await notificationsApi.clearRead();
      notify.success(getDictionary(language).notifications.clearReadSuccess);
    } catch {
      notify.error(getDictionary(language).notifications.clearReadFailed);
      void refreshRecent();
    }
  }, [refreshRecent, language]);

  return (
    <NotificationsContext.Provider
      value={{
        recentNotifications,
        unreadCount,
        isLoading,
        isConnected,
        refreshRecent,
        markAsRead,
        markAllAsRead,
        removeNotification,
        clearReadNotifications,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error(
      "useNotifications must be used within a NotificationsProvider",
    );
  }
  return ctx;
}
