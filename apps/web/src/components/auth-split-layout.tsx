"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Pause, Play } from "lucide-react";
import { MotorBayMark } from "@/components/motorbay-mark";

export interface AuthPromoHighlight {
  icon: ReactNode;
  accent: "blue" | "emerald" | "amber";
  title: string;
  description: string;
}

export interface AuthSplitLayoutProps {
  children: ReactNode;
  layout?: "login" | "register";
  badgeLabel: string;
  eyebrow: string;
  headline: string;
  description: string;
  highlights: AuthPromoHighlight[];
  videoSrc: string;
  posterSrc: string;
  videoLabel: string;
  footerPrompt?: string;
  footerLinkLabel?: string;
  footerLinkHref?: string;
}

const ACCENT_STYLES: Record<AuthPromoHighlight["accent"], string> = {
  blue: "bg-[#2563EB]/25 text-[#60A5FA] ring-1 ring-[#60A5FA]/30",
  emerald: "bg-[#10B981]/20 text-[#34D399] ring-1 ring-[#34D399]/30",
  amber: "bg-[#F59E0B]/20 text-[#FBBF24] ring-1 ring-[#FBBF24]/30",
};

export function AuthSplitLayout({
  children,
  layout = "login",
  badgeLabel,
  eyebrow,
  headline,
  description,
  highlights,
  videoSrc,
  posterSrc,
  videoLabel,
  footerPrompt = "Want to explore first?",
  footerLinkLabel = "Browse live listings",
  footerLinkHref = "/",
}: AuthSplitLayoutProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || videoError) {
      return;
    }

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    video.muted = true;

    if (prefersReducedMotion) {
      video.pause();
      setIsPaused(true);
      return;
    }

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        setIsPaused(true);
      });
    }
  }, [videoError, videoSrc]);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video || videoError) {
      return;
    }

    if (video.paused) {
      video.muted = true;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          setIsPaused(true);
        });
      }
      setIsPaused(false);
    } else {
      video.pause();
      setIsPaused(true);
    }
  }

  const leftColClass =
    layout === "register"
      ? "lg:col-span-6"
      : "flex flex-col justify-center lg:col-span-5";

  const rightColClass =
    layout === "register"
      ? "lg:col-span-6 lg:sticky lg:top-24 lg:self-start"
      : "lg:col-span-7";

  const rightCardHeightClass =
    layout === "register" ? "lg:min-h-[660px]" : "lg:min-h-[640px]";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
        <div className={leftColClass}>{children}</div>

        <aside className={rightColClass} aria-label={videoLabel}>
          <div
            className={`relative flex min-h-[440px] flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#0B1120] p-6 text-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.35)] sm:p-8 lg:p-10 dark:border-[#334155] ${rightCardHeightClass}`}
          >
            {/* Always-present poster fallback so the frame never flashes blank */}
            <img
              src={posterSrc}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />

            {!videoError && (
              <video
                ref={videoRef}
                src={videoSrc}
                poster={posterSrc}
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                aria-hidden="true"
                onError={() => setVideoError(true)}
                onPlay={() => setIsPaused(false)}
                onPause={() => setIsPaused(true)}
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}

            {/* Contrast scrims and subtle cobalt atmospheric highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/70 to-[#0B1120]/30"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(37,99,235,0.28),transparent_55%)]"
            />

            {/* Top bar */}
            <div className="relative z-10 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0B1120]/60 px-3 py-1.5 text-xs font-medium text-white/95 backdrop-blur-md">
                <MotorBayMark className="h-5 w-5 shrink-0" />
                <span>{badgeLabel}</span>
              </span>

              {!videoError && (
                <button
                  type="button"
                  onClick={togglePlayback}
                  aria-label={
                    isPaused
                      ? "Play background showcase video"
                      : "Pause background showcase video"
                  }
                  aria-pressed={isPaused}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-[#0B1120]/60 px-3 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md transition hover:bg-[#0B1120]/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"
                >
                  {isPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Play</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Lower editorial showcase block */}
            <div className="relative z-10 mt-10 space-y-6 lg:mt-auto">
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#60A5FA]">
                  {eyebrow}
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-[2.1rem] lg:leading-[1.15]">
                  {headline}
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-slate-200/90 sm:text-[15px]">
                  {description}
                </p>
              </div>

              <div className="space-y-3">
                {highlights.map((item) => (
                  <div
                    key={item.title}
                    className="flex items-start gap-3.5 rounded-xl border border-white/12 bg-[#0F172A]/60 p-3.5 backdrop-blur-md"
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ACCENT_STYLES[item.accent]}`}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-4 text-xs text-slate-300 sm:text-sm">
                <span>{footerPrompt}</span>
                <Link
                  href={footerLinkHref}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#60A5FA] transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"
                >
                  <span>{footerLinkLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
