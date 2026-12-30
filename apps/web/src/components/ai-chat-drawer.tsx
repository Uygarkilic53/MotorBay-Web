"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FIELD_LIMITS,
  type AiChatHistoryItem,
  type AiChatPageContext,
  type AiChatQuotaDto,
  type AiListingCardDto,
  type AiNavigationActionDto,
} from "@repo/shared";
import {
  ArrowRight,
  BadgeCheck,
  CarFront,
  CheckCircle2,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  Lock,
  MapPin,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  AiCornerPeekMascot,
  AiMascot,
  AiRunnerMascot,
  type AiMascotMood,
} from "@/components/ai-mascot";
import { LoadingSpinner } from "@/components/loading-spinner";
import { aiApi, ApiClientError } from "@/lib/api";
import { formatMileage, formatPrice, getFuelTypeLabel } from "@/lib/format";
import { notify } from "@/lib/toast";
import { useAuth, useI18n } from "@/providers/auth-provider";

interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  listings?: AiListingCardDto[];
  actions?: AiNavigationActionDto[];
}

const HIDDEN_ROUTE_PREFIXES = ["/admin", "/login", "/register", "/maintenance"];
const STORAGE_PREFIX = "motorbay_ai_chat_v1:";
const LAUNCHER_HIDDEN_STORAGE_KEY = "motorbay_ai_launcher_hidden_v1";

type LauncherPhase = "visible" | "hiding" | "hidden" | "showing";

const HIDE_ANIM_MS = 840;
const SHOW_ANIM_MS = 960;
const REDUCED_MOTION_ANIM_MS = 180;
const DEFAULT_RUN_DX = 196;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
}

function isSafeInternalHref(href: string): boolean {
  return (
    href.startsWith("/") &&
    !href.startsWith("//") &&
    !href.startsWith("/admin") &&
    !href.includes("..")
  );
}

/**
 * Safely renders assistant text with paragraphs, bullet points, **bold**, and
 * internal MotorBay [label](/path) links without dangerouslySetInnerHTML.
 */
function renderInlineTokens(
  text: string,
  onNavigate?: () => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\[[^\]]+\]\(\/[^)\s]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeInternalHref(linkMatch[2]!)) {
        nodes.push(
          <Link
            key={`l-${keyIdx++}`}
            href={linkMatch[2]!}
            onClick={onNavigate}
            className="font-medium text-[#2563EB] underline decoration-[#2563EB]/40 underline-offset-2 hover:text-[#1D4ED8] dark:text-[#60A5FA] dark:decoration-[#60A5FA]/40"
          >
            {linkMatch[1]}
          </Link>,
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function FormattedAssistantText({
  text,
  onNavigate,
}: {
  text: string;
  onNavigate?: () => void;
}) {
  const lines = text.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keyPrefix: number) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyPrefix}`} className="my-1.5 space-y-1 pl-4 list-disc">
        {bulletBuffer.map((item, idx) => (
          <li key={`li-${keyPrefix}-${idx}`} className="leading-relaxed">
            {renderInlineTokens(item, onNavigate)}
          </li>
        ))}
      </ul>,
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushBullets(index);
      return;
    }

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      bulletBuffer.push(bulletMatch[1]!);
      return;
    }

    flushBullets(index);
    blocks.push(
      <p key={`p-${index}`} className="leading-relaxed not-first:mt-1.5">
        {renderInlineTokens(trimmed, onNavigate)}
      </p>,
    );
  });

  flushBullets(lines.length);

  return <div className="space-y-0.5">{blocks}</div>;
}

function purgeOtherChatSessions(keepUserId?: string) {
  if (typeof window === "undefined") return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (
        key &&
        key.startsWith(STORAGE_PREFIX) &&
        key !== (keepUserId ? `${STORAGE_PREFIX}${keepUserId}` : "")
      ) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function AiChatDrawer() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const { language, dict, fmt } = useI18n();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [quota, setQuota] = useState<AiChatQuotaDto | null>(null);
  const [quotaLoading, setQuotaLoading] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [dailyCapHit, setDailyCapHit] = useState(false);

  // Situational mascot state signals
  const [isUserTyping, setIsUserTyping] = useState(false);
  const [justAnswered, setJustAnswered] = useState(false);
  const [launcherPhase, setLauncherPhase] = useState<LauncherPhase>("visible");
  const [justEnteredCorner, setJustEnteredCorner] = useState(false);
  const [runDx, setRunDx] = useState<number>(DEFAULT_RUN_DX);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answeredTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const launcherTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const launcherWrapperRef = useRef<HTMLDivElement | null>(null);
  const mascotSlotRef = useRef<HTMLSpanElement | null>(null);
  const cornerStageRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const hydratedUserIdRef = useRef<string | null>(null);

  const isHiddenRoute = HIDDEN_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  // Derive active page context (listingSlug when on /listings/<slug> except /listings/new)
  const listingSlug = useMemo(() => {
    if (!pathname.startsWith("/listings/")) return undefined;
    const slug = pathname.slice("/listings/".length).split("/")[0];
    if (!slug || slug === "new") return undefined;
    return slug;
  }, [pathname]);

  const pageKind = useMemo(() => {
    if (listingSlug) return "listing" as const;
    if (pathname.startsWith("/dealerships")) return "dealerships" as const;
    if (pathname.startsWith("/dashboard") || pathname === "/listings/new") {
      return "dashboard" as const;
    }
    return "home" as const;
  }, [listingSlug, pathname]);

  const buildCurrentPageUrl = useCallback((): string => {
    if (typeof window === "undefined") return pathname || "/";
    const search = window.location.search || "";
    return `${pathname || "/"}${search}`;
  }, [pathname]);

  const buildPageContext = useCallback((): AiChatPageContext => {
    const searchQuery =
      typeof window !== "undefined" && window.location.search
        ? window.location.search.slice(0, 500)
        : undefined;
    return {
      pathname: pathname || "/",
      ...(listingSlug ? { listingSlug } : {}),
      ...(searchQuery ? { searchQuery } : {}),
    };
  }, [pathname, listingSlug]);

  // Sync per-user sessionStorage history and purge on logout, expiry, or account switch
  useEffect(() => {
    if (authLoading) return;
    const currentUserId = user?.id ?? null;

    if (!currentUserId) {
      purgeOtherChatSessions(undefined);
      hydratedUserIdRef.current = null;
      setMessages([]);
      setQuota(null);
      setCooldownSeconds(0);
      setDailyCapHit(false);
      return;
    }

    if (hydratedUserIdRef.current !== currentUserId) {
      purgeOtherChatSessions(currentUserId);
      try {
        const raw = window.sessionStorage.getItem(
          `${STORAGE_PREFIX}${currentUserId}`,
        );
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            setMessages(parsed.slice(-20) as ChatMessage[]);
          } else {
            setMessages([]);
          }
        } else {
          setMessages([]);
        }
      } catch {
        setMessages([]);
      }
      hydratedUserIdRef.current = currentUserId;
    }
  }, [authLoading, user?.id]);

  // Persist messages to sessionStorage only after active user's storage has hydrated
  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    if (hydratedUserIdRef.current !== user.id) return;
    try {
      window.sessionStorage.setItem(
        `${STORAGE_PREFIX}${user.id}`,
        JSON.stringify(messages.slice(-20)),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [messages, user?.id]);

  // Fetch non-consuming AI quota when signed-in user opens the drawer
  useEffect(() => {
    if (!open || !user) return;
    let active = true;
    setQuotaLoading(true);
    aiApi
      .quota()
      .then((res) => {
        if (!active) return;
        setQuota(res.quota);
        if (res.quota.dailyRemaining <= 0) {
          setDailyCapHit(true);
        } else {
          setDailyCapHit(false);
        }
      })
      .catch(() => {
        // non-blocking; quota will also refresh after sending a message
      })
      .finally(() => {
        if (active) setQuotaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, user]);

  // Cooldown 1-second countdown timer
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const measureRunDistance = useCallback(() => {
    if (typeof window === "undefined") return;
    const wrapperEl = launcherWrapperRef.current;
    const stageEl = cornerStageRef.current;
    if (!wrapperEl || !stageEl) return;

    const wrapperRect = wrapperEl.getBoundingClientRect();
    const stageRect = stageEl.getBoundingClientRect();
    if (wrapperRect.width <= 0 || stageRect.width <= 0) return;

    const slotEl = mascotSlotRef.current;
    const slotRect = slotEl?.getBoundingClientRect();
    const slotCenterX =
      launcherPhase === "visible" && slotRect && slotRect.width > 0
        ? slotRect.left + slotRect.width / 2
        : wrapperRect.left + 22;

    const cornerCenterX = stageRect.left + stageRect.width / 2;
    const nextDx = Math.max(
      88,
      Math.round((cornerCenterX - slotCenterX) * 10) / 10,
    );
    setRunDx(nextDx);
  }, [launcherPhase]);

  useIsomorphicLayoutEffect(() => {
    if (isHiddenRoute) return;
    if (launcherPhase === "visible" || launcherPhase === "showing") {
      measureRunDistance();
    }
  }, [isHiddenRoute, launcherPhase, language, measureRunDistance]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => measureRunDistance();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [measureRunDistance]);

  // Hydrate launcher hide/show preference after mount (avoids SSR mismatch)
  useEffect(() => {
    measureRunDistance();
    try {
      if (window.localStorage.getItem(LAUNCHER_HIDDEN_STORAGE_KEY) === "1") {
        setJustEnteredCorner(false);
        setLauncherPhase("hidden");
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Settle transient animation cleanly if navigating to a hidden route mid-run
  useEffect(() => {
    if (!isHiddenRoute) return;
    if (launcherTimerRef.current) {
      clearTimeout(launcherTimerRef.current);
      launcherTimerRef.current = null;
    }
    setLauncherPhase((prev) =>
      prev === "hiding" ? "hidden" : prev === "showing" ? "visible" : prev,
    );
  }, [isHiddenRoute]);

  // Cleanup mascot & launcher timers on unmount
  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (answeredTimerRef.current) clearTimeout(answeredTimerRef.current);
      if (launcherTimerRef.current) clearTimeout(launcherTimerRef.current);
    };
  }, []);

  // Escape key closes drawer
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  // Smooth auto-scroll on new messages
  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [open, messages, sending]);

  // Compute live situational mascot mood
  const mascotMood: AiMascotMood = useMemo(() => {
    if (!user) return "locked";
    if (cooldownSeconds > 0 || dailyCapHit) return "cooldown";
    if (sending) return "thinking";
    if (isUserTyping) return "typing";
    if (justAnswered) return "answering";
    return "idle";
  }, [user, cooldownSeconds, dailyCapHit, sending, isUserTyping, justAnswered]);

  const mascotStatusLabel = useMemo(() => {
    switch (mascotMood) {
      case "typing":
        return dict.aiChat.moodTyping;
      case "thinking":
        return dict.aiChat.moodThinking;
      case "answering":
        return dict.aiChat.moodAnswering;
      case "locked":
        return dict.aiChat.moodLocked;
      case "cooldown":
        return dict.aiChat.moodCooldown;
      default:
        return dict.aiChat.moodIdle;
    }
  }, [mascotMood, dict]);

  const suggestedPrompts = useMemo(() => {
    if (pageKind === "listing") {
      return [
        dict.aiChat.listingPrompt1,
        dict.aiChat.listingPrompt2,
        dict.aiChat.listingPrompt3,
      ];
    }
    if (pageKind === "dealerships") {
      return [
        dict.aiChat.dealerPrompt1,
        dict.aiChat.dealerPrompt2,
        dict.aiChat.dealerPrompt3,
      ];
    }
    if (pageKind === "dashboard") {
      return [
        dict.aiChat.dashboardPrompt1,
        dict.aiChat.dashboardPrompt2,
        dict.aiChat.dashboardPrompt3,
      ];
    }
    return [dict.aiChat.prompt1, dict.aiChat.prompt2, dict.aiChat.prompt3];
  }, [pageKind, dict]);

  if (isHiddenRoute) {
    return null;
  }

  function handleInputChange(nextValue: string) {
    setInput(nextValue);
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }
    if (nextValue.trim().length > 0) {
      setIsUserTyping(true);
      typingTimerRef.current = setTimeout(() => {
        setIsUserTyping(false);
      }, 1500);
    } else {
      setIsUserTyping(false);
    }
  }

  function handleOpenDrawer() {
    if (launcherPhase === "hiding") return;
    if (launcherPhase === "showing") {
      if (launcherTimerRef.current) {
        clearTimeout(launcherTimerRef.current);
        launcherTimerRef.current = null;
      }
      setLauncherPhase("visible");
    }
    setOpen(true);
  }

  function handleHideLauncher() {
    if (launcherPhase !== "visible") return;
    if (launcherTimerRef.current) clearTimeout(launcherTimerRef.current);
    measureRunDistance();
    setOpen(false);
    setJustEnteredCorner(true);
    setLauncherPhase("hiding");
    try {
      window.localStorage.setItem(LAUNCHER_HIDDEN_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
    const duration = prefersReducedMotion()
      ? REDUCED_MOTION_ANIM_MS
      : HIDE_ANIM_MS;
    launcherTimerRef.current = setTimeout(() => {
      launcherTimerRef.current = null;
      setLauncherPhase("hidden");
    }, duration);
  }

  function handleShowLauncher() {
    if (launcherPhase !== "hidden") return;
    if (launcherTimerRef.current) clearTimeout(launcherTimerRef.current);
    setJustEnteredCorner(false);
    setLauncherPhase("showing");
    try {
      window.localStorage.setItem(LAUNCHER_HIDDEN_STORAGE_KEY, "0");
    } catch {
      // ignore storage errors
    }
    const duration = prefersReducedMotion()
      ? REDUCED_MOTION_ANIM_MS
      : SHOW_ANIM_MS;
    launcherTimerRef.current = setTimeout(() => {
      launcherTimerRef.current = null;
      setLauncherPhase("visible");
    }, duration);
  }

  function handleClearChat() {
    setMessages([]);
    setJustAnswered(false);
    if (user?.id && typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(`${STORAGE_PREFIX}${user.id}`);
      } catch {
        // ignore
      }
    }
  }

  function handleNavigateCloseOnMobile() {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setOpen(false);
    }
  }

  function handleActionClick(action: AiNavigationActionDto) {
    if (!isSafeInternalHref(action.href)) return;
    router.push(action.href);
    handleNavigateCloseOnMobile();
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending || !user || cooldownSeconds > 0 || dailyCapHit) {
      return;
    }

    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }
    setIsUserTyping(false);

    const historyPayload: AiChatHistoryItem[] = messages
      .slice(-FIELD_LIMITS.aiChatHistoryMaxItems)
      .map((m) => ({
        role: m.sender,
        text: m.text.slice(0, FIELD_LIMITS.aiChatHistoryMessage.max),
      }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);
    setJustAnswered(false);

    try {
      const response = await aiApi.chat({
        message: trimmed,
        history: historyPayload,
        pageContext: buildPageContext(),
        language,
      });

      setQuota(response.quota);
      setDailyCapHit(response.quota.dailyRemaining <= 0);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "assistant",
          text: response.reply,
          listings: response.listings,
          actions: response.actions,
        },
      ]);

      // Trigger celebratory mascot answering animation
      setJustAnswered(true);
      if (answeredTimerRef.current) {
        clearTimeout(answeredTimerRef.current);
      }
      answeredTimerRef.current = setTimeout(() => {
        setJustAnswered(false);
      }, 3600);
    } catch (error) {
      // Roll back optimistic user bubble & restore input so history stays strictly alternating
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      setInput(trimmed);

      if (error instanceof ApiClientError) {
        if (error.status === 429) {
          const isDaily = error.details?.some(
            (d) => d.path === "quota" && d.message === "daily",
          );
          if (isDaily) {
            setDailyCapHit(true);
          } else {
            setCooldownSeconds(Math.min(120, error.retryAfterSeconds ?? 60));
          }
        }
        notify.error(error.message);
      } else {
        notify.error(dict.aiChat.unreachableError);
      }
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void sendMessage(input);
  }

  const nextParam = encodeURIComponent(buildCurrentPageUrl());
  const tierLabel =
    quota?.tier === "ADMIN"
      ? dict.aiChat.quotaAdmin
      : quota?.tier === "PRO"
        ? dict.aiChat.quotaPro
        : dict.aiChat.quotaFree;

  const contextPillText =
    pageKind === "listing"
      ? dict.aiChat.viewingAdvertContext
      : pageKind === "dealerships"
        ? dict.aiChat.viewingDealershipsContext
        : pageKind === "dashboard"
          ? dict.aiChat.viewingDashboardContext
          : null;

  const launcherMascotMood: AiMascotMood = open
    ? mascotMood
    : user
      ? "idle"
      : "locked";

  const runnerStyle = { "--mb-run-dx": `${runDx}px` } as CSSProperties;

  return (
    <>
      {/* Zero-height bottom-right corner stage anchor (72px wide flush at right corner) */}
      <div
        ref={cornerStageRef}
        aria-hidden="true"
        className="pointer-events-none fixed right-0.5 bottom-0 z-40 h-0 w-[72px]"
      />

      {/* Full-body running character overlay during Hide (runs right to corner) & Show (runs left & fades to normal) */}
      {(launcherPhase === "hiding" || launcherPhase === "showing") && (
        <div
          data-testid="ai-launcher-runner"
          aria-hidden="true"
          style={runnerStyle}
          className={`mb-launcher-runner pointer-events-none fixed right-0.5 bottom-0 z-40 flex w-[72px] justify-center ${
            launcherPhase === "hiding"
              ? "mb-runner-to-corner"
              : "mb-runner-from-corner"
          }`}
        >
          <AiRunnerMascot
            direction={launcherPhase === "hiding" ? "right" : "left"}
            locked={!user}
          />
        </div>
      )}

      {launcherPhase === "hidden" ? (
        <button
          type="button"
          onClick={handleShowLauncher}
          data-testid="ai-chat-show"
          aria-label={dict.aiChat.showLauncherAria}
          title={dict.aiChat.showLauncherAria}
          className="group fixed right-0.5 bottom-0 z-40 flex w-[72px] cursor-pointer flex-col items-center border-0 bg-transparent p-0 leading-none focus:outline-none"
        >
          {/* Floating label tooltip on hover / keyboard focus */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-1.5 bottom-full mb-1 hidden whitespace-nowrap rounded-full border border-[#2563EB]/30 bg-[#0F172A]/95 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-lg transition-all duration-200 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-visible:-translate-y-0.5 group-focus-visible:opacity-100 sm:block dark:border-[#60A5FA]/35 dark:bg-[#1E293B]"
          >
            {dict.aiChat.triggerBtn}
          </span>

          {/* Compact micro up-chevron toggle indicator tucked snugly above peeking antenna */}
          <span
            aria-hidden="true"
            className="relative z-10 -mb-1.5 inline-flex h-3.5 items-center justify-center rounded-full border border-white/35 bg-[#2563EB] px-1 text-white shadow-sm shadow-blue-600/35 transition duration-200 group-hover:-translate-y-1 group-hover:bg-[#1D4ED8] group-focus-visible:ring-2 group-focus-visible:ring-[#2563EB] group-focus-visible:ring-offset-1 dark:group-focus-visible:ring-offset-[#0B1120]"
          >
            <ChevronUp className="h-2.5 w-2.5 stroke-[2.8]" />
          </span>

          {/* Compact two-handed corner-gripping mascot peeking up strictly to eye level */}
          <AiCornerPeekMascot entering={justEnteredCorner} locked={!user} />
        </button>
      ) : (
        <div
          ref={launcherWrapperRef}
          className="fixed right-5 bottom-5 z-40"
        >
          <div
            data-testid="ai-chat-launcher"
            data-phase={launcherPhase}
            className={`inline-flex items-center rounded-full bg-[#2563EB] text-white shadow-lg shadow-blue-600/30 ${
              launcherPhase === "hiding"
                ? "mb-launcher-pill-hiding"
                : launcherPhase === "showing"
                  ? "mb-launcher-pill-showing"
                  : "transition hover:-translate-y-0.5"
            }`}
          >
            <button
              type="button"
              onClick={handleOpenDrawer}
              data-testid="ai-chat-trigger"
              className="inline-flex items-center gap-2 rounded-l-full py-2.5 pr-3 pl-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:ring-offset-2 dark:focus:ring-offset-[#0B1120]"
            >
              <span
                ref={mascotSlotRef}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center"
              >
                <AiMascot mood={launcherMascotMood} size="xs" />
              </span>
              <span>{dict.aiChat.triggerBtn}</span>
            </button>
            <span aria-hidden="true" className="h-5 w-px bg-white/25" />
            <button
              type="button"
              onClick={handleHideLauncher}
              data-testid="ai-chat-hide"
              aria-label={dict.aiChat.hideLauncherAria}
              title={dict.aiChat.hideLauncherAria}
              className="inline-flex items-center justify-center rounded-r-full py-2.5 pr-3 pl-2 text-white/85 transition hover:bg-[#1D4ED8] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:ring-offset-2 dark:focus:ring-offset-[#0B1120]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />

          <aside
            aria-label={dict.aiChat.title}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl dark:border-[#334155] dark:bg-[#0B1120]"
          >
            {/* Header with live situational animated mascot */}
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-3.5 dark:border-[#334155]">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] ring-1 ring-[#2563EB]/15 dark:bg-[#1E293B] dark:ring-[#60A5FA]/20">
                  <AiMascot mood={mascotMood} size="md" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-display text-sm font-bold text-[#0F172A] dark:text-white">
                      {dict.aiChat.title}
                    </h2>
                    <span
                      data-testid="ai-mascot-status"
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        mascotMood === "thinking" || mascotMood === "typing"
                          ? "bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300"
                          : mascotMood === "answering"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                            : mascotMood === "cooldown" || mascotMood === "locked"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          mascotMood === "thinking" || mascotMood === "typing"
                            ? "animate-pulse bg-sky-500"
                            : mascotMood === "answering"
                              ? "bg-emerald-500"
                              : mascotMood === "cooldown" || mascotMood === "locked"
                                ? "bg-amber-500"
                                : "bg-blue-500"
                        }`}
                      />
                      {mascotStatusLabel}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {dict.aiChat.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {user && messages.length > 0 && (
                  <button
                    type="button"
                    aria-label={dict.aiChat.clearChat}
                    title={dict.aiChat.clearChat}
                    onClick={handleClearChat}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {dict.aiChat.clearChat}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label={dict.aiChat.closeAria}
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Signed-in Status Subbar: Context Pill + Tier Quota Badge */}
            {user && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-[11px] dark:border-[#334155] dark:bg-[#0F172A]">
                <div className="flex items-center gap-1.5 text-[#475569] dark:text-[#94A3B8]">
                  <Compass className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                  <span>{contextPillText ?? dict.aiChat.sessionNote}</span>
                </div>

                <div
                  data-testid="ai-quota-badge"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-0.5 font-medium text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                >
                  {quotaLoading && !quota ? (
                    <LoadingSpinner size="xs" />
                  ) : quota ? (
                    <>
                      <span
                        className={`font-semibold ${
                          quota.tier === "PRO" || quota.tier === "ADMIN"
                            ? "text-[#2563EB] dark:text-[#60A5FA]"
                            : "text-[#475569] dark:text-[#CBD5E1]"
                        }`}
                      >
                        {tierLabel}
                      </span>
                      <span className="text-[#CBD5E1] dark:text-[#475569]">•</span>
                      <span>
                        {fmt(dict.aiChat.quotaRemaining, {
                          remaining: quota.dailyRemaining,
                          limit: quota.dailyLimit,
                        })}
                      </span>
                    </>
                  ) : (
                    <span>{dict.aiChat.quotaFree}</span>
                  )}
                </div>
              </div>
            )}

            {/* Main Drawer Body */}
            {authLoading ? (
              <div className="flex flex-1 items-center justify-center p-6">
                <LoadingSpinner size="md" label={dict.aiChat.thinking} />
              </div>
            ) : !user ? (
              /* Signed-Out Guest Teaser View */
              <div
                data-testid="ai-guest-teaser"
                className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center"
              >
                <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE] shadow-inner ring-1 ring-[#2563EB]/15 dark:from-[#1E293B] dark:to-[#0F172A] dark:ring-[#60A5FA]/20">
                  <AiMascot mood="locked" size="lg" />
                </div>

                <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <Lock className="h-3.5 w-3.5" />
                  {dict.aiChat.guestBadge}
                </span>

                <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {dict.aiChat.guestTitle}
                </h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  {dict.aiChat.guestDesc}
                </p>

                <ul className="mt-5 w-full space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-left text-xs text-[#334155] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
                  {[
                    dict.aiChat.guestFeature1,
                    dict.aiChat.guestFeature2,
                    dict.aiChat.guestFeature3,
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex w-full flex-col gap-2.5">
                  <Link
                    href={`/login?next=${nextParam}`}
                    onClick={() => setOpen(false)}
                    data-testid="ai-guest-signin"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
                  >
                    <Sparkles className="h-4 w-4" />
                    {dict.aiChat.guestSignInBtn}
                  </Link>
                  <Link
                    href={`/register?next=${nextParam}`}
                    onClick={() => setOpen(false)}
                    data-testid="ai-guest-register"
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:border-[#2563EB] hover:text-[#2563EB] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:hover:border-[#60A5FA]"
                  >
                    {dict.aiChat.guestRegisterBtn}
                  </Link>
                </div>
              </div>
            ) : (
              /* Signed-In Interactive Conversation */
              <>
                <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                  {/* Welcome Bubble */}
                  <div className="flex items-start gap-2.5">
                    <AiMascot
                      mood={messages.length === 0 ? mascotMood : "idle"}
                      size="sm"
                      className="mt-0.5"
                    />
                    <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm leading-relaxed text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC]">
                      {dict.aiChat.welcome}
                    </div>
                  </div>

                  {/* Conversation Turns */}
                  {messages.map((msg) => (
                    <div key={msg.id} className="space-y-2.5">
                      <div
                        className={`flex ${
                          msg.sender === "user"
                            ? "justify-end"
                            : "items-start justify-start gap-2.5"
                        }`}
                      >
                        {msg.sender === "assistant" && (
                          <AiMascot mood="idle" size="sm" className="mt-0.5" />
                        )}
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            msg.sender === "user"
                              ? "rounded-tr-md bg-[#2563EB] text-white"
                              : "rounded-tl-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
                          }`}
                        >
                          {msg.sender === "assistant" ? (
                            <FormattedAssistantText
                              text={msg.text}
                              onNavigate={handleNavigateCloseOnMobile}
                            />
                          ) : (
                            msg.text
                          )}
                        </div>
                      </div>

                      {/* Grounded Rich Vehicle Suggestion Cards */}
                      {msg.sender === "assistant" &&
                        msg.listings &&
                        msg.listings.length > 0 && (
                          <div className="space-y-2 pl-10">
                            {msg.listings.map((card) => (
                              <Link
                                key={card.id}
                                href={`/listings/${card.slug}`}
                                onClick={handleNavigateCloseOnMobile}
                                data-testid="ai-vehicle-card"
                                className="group flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-2.5 shadow-xs transition hover:border-[#2563EB]/60 hover:shadow-md dark:border-[#334155] dark:bg-[#1E293B] dark:hover:border-[#60A5FA]/60"
                              >
                                <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-[#F1F5F9] dark:bg-[#0F172A]">
                                  {card.coverImageUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={card.coverImageUrl}
                                      alt={card.title}
                                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
                                      <CarFront className="h-6 w-6" />
                                    </div>
                                  )}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-1.5">
                                    <p className="truncate text-xs font-semibold text-[#0F172A] group-hover:text-[#2563EB] dark:text-white dark:group-hover:text-[#60A5FA]">
                                      {card.title}
                                    </p>
                                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#2563EB]" />
                                  </div>

                                  <p className="mt-0.5 text-sm font-bold text-[#2563EB] dark:text-[#60A5FA]">
                                    {formatPrice(card.price, card.currency)}
                                  </p>

                                  <p className="mt-0.5 truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                    {card.year} · {formatMileage(card.mileage)} ·{" "}
                                    {getFuelTypeLabel(card.fuelType, language)}
                                  </p>

                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    <span className="inline-flex items-center gap-0.5 text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                      <MapPin className="h-2.5 w-2.5" />
                                      {card.city}
                                    </span>

                                    {card.isVerifiedDealer && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-[#2563EB] dark:bg-blue-950/60 dark:text-[#60A5FA]">
                                        <BadgeCheck className="h-2.5 w-2.5" />
                                        {dict.aiChat.verifiedDealerBadge}
                                      </span>
                                    )}

                                    {card.isAccidentFree ? (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                        <ShieldCheck className="h-2.5 w-2.5" />
                                        {dict.aiChat.accidentFreeBadge}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                        <ShieldAlert className="h-2.5 w-2.5" />
                                        {fmt(dict.aiChat.tramerLabel, {
                                          amount: formatPrice(
                                            card.tramerRecordTry,
                                            card.currency,
                                          ),
                                        })}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </Link>
                            ))}
                          </div>
                        )}

                      {/* One-Click Filter / Route Action Chips */}
                      {msg.sender === "assistant" &&
                        msg.actions &&
                        msg.actions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pl-10">
                            {msg.actions.map((action) => (
                              <button
                                key={`${action.href}-${action.label}`}
                                type="button"
                                data-testid="ai-action-chip"
                                onClick={() => handleActionClick(action)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-1.5 text-xs font-medium text-[#1D4ED8] transition hover:border-[#2563EB] hover:bg-[#DBEAFE] dark:border-[#60A5FA]/30 dark:bg-[#1E293B] dark:text-[#93C5FD] dark:hover:border-[#60A5FA]"
                              >
                                {action.kind === "filter" ? (
                                  <Search className="h-3 w-3" />
                                ) : action.kind === "listing" ? (
                                  <ExternalLink className="h-3 w-3" />
                                ) : (
                                  <Compass className="h-3 w-3" />
                                )}
                                <span>{action.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  ))}

                  {/* Thinking Indicator with Mascot + Mandatory LoadingSpinner */}
                  {sending && (
                    <div className="flex items-start gap-2.5">
                      <AiMascot mood="thinking" size="sm" className="mt-0.5" />
                      <div className="rounded-2xl rounded-tl-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 dark:border-[#334155] dark:bg-[#1E293B]">
                        <LoadingSpinner size="sm" label={dict.aiChat.thinking} />
                      </div>
                    </div>
                  )}

                  {/* Context-Aware Bilingual Starter Prompts */}
                  <div className="pt-2">
                    <p className="mb-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {dict.aiChat.tryAsking}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {suggestedPrompts.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={sending || cooldownSeconds > 0 || dailyCapHit}
                          onClick={() => void sendMessage(prompt)}
                          className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-left text-xs text-[#334155] transition hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:hover:border-[#60A5FA]"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div ref={messagesEndRef} />
                </div>

                {/* Cooldown / Daily Cap Alert Banner */}
                {(cooldownSeconds > 0 || dailyCapHit) && (
                  <div
                    data-testid="ai-cooldown-banner"
                    className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 shrink-0" />
                      <span>
                        {dailyCapHit
                          ? fmt(dict.aiChat.dailyCapHint, {
                              limit: quota?.dailyLimit ?? 20,
                            })
                          : fmt(dict.aiChat.cooldownBanner, {
                              seconds: cooldownSeconds,
                            })}
                      </span>
                    </div>
                    {dailyCapHit && quota?.tier === "FREE" && (
                      <Link
                        href="/dashboard?tab=billing"
                        onClick={() => setOpen(false)}
                        className="shrink-0 font-semibold text-[#2563EB] underline dark:text-[#60A5FA]"
                      >
                        {dict.aiChat.upgradeProLink}
                      </Link>
                    )}
                  </div>
                )}

                {/* Input Bar */}
                <form
                  onSubmit={handleSubmit}
                  className="border-t border-[#E2E8F0] p-4 dark:border-[#334155]"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.aiChatMessage.max}
                      value={input}
                      disabled={sending || cooldownSeconds > 0 || dailyCapHit}
                      onChange={(e) => handleInputChange(e.target.value)}
                      placeholder={dict.aiChat.inputPlaceholder}
                      className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none disabled:opacity-60 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={
                        sending ||
                        !input.trim() ||
                        cooldownSeconds > 0 ||
                        dailyCapHit
                      }
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
