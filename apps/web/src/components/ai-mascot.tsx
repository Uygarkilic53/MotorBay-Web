"use client";

import { useId } from "react";

export type AiMascotMood =
  | "idle"
  | "typing"
  | "thinking"
  | "answering"
  | "locked"
  | "cooldown"
  | "hiding"
  | "peeking";

interface AiMascotProps {
  mood?: AiMascotMood;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASS: Record<NonNullable<AiMascotProps["size"]>, string> = {
  xs: "h-6 w-6",
  sm: "h-8 w-8",
  md: "h-11 w-11",
  lg: "h-16 w-16",
};

/**
 * Situational animated MotorBay AI Copilot Mascot ("Rev").
 * Reacts visually to idle, user typing, AI thinking, answering/celebrating,
 * guest locked teaser, and rate-limit cooldown states.
 */
export function AiMascot({
  mood = "idle",
  size = "md",
  className = "",
}: AiMascotProps) {
  const uid = useId().replace(/:/g, "");
  const shellGradId = `mb-shell-${uid}`;
  const visorGradId = `mb-visor-${uid}`;
  const glowGradId = `mb-glow-${uid}`;

  const bodyAnimClass =
    mood === "hiding"
      ? "mb-mascot-sprint"
      : mood === "peeking"
        ? "mb-mascot-peek"
        : mood === "typing"
          ? "mb-mascot-listen"
          : mood === "answering"
            ? "mb-mascot-cheer"
            : mood === "cooldown"
              ? "mb-mascot-cooldown"
              : "mb-mascot-float";

  const accentColor =
    mood === "cooldown"
      ? "#F59E0B"
      : mood === "locked"
        ? "#FBBF24"
        : mood === "answering"
          ? "#34D399"
          : mood === "typing"
            ? "#38BDF8"
            : "#60A5FA";

  const beaconColor =
    mood === "cooldown"
      ? "#F59E0B"
      : mood === "answering"
        ? "#10B981"
        : mood === "thinking"
          ? "#38BDF8"
          : mood === "typing"
            ? "#22D3EE"
            : "#60A5FA";

  return (
    <span
      data-testid="ai-mascot"
      data-mood={mood}
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${SIZE_CLASS[size]} ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient
            id={shellGradId}
            x1="14"
            y1="12"
            x2="50"
            y2="54"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient
            id={visorGradId}
            x1="16"
            y1="26"
            x2="48"
            y2="46"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <radialGradient id={glowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.45" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ambient status aura */}
        <circle cx="32" cy="34" r="27" fill={`url(#${glowGradId})`} />

        {/* Thinking: rotating turbo-diagnostic orbit ring */}
        {mood === "thinking" && (
          <g className="mb-mascot-orbit">
            <circle
              cx="32"
              cy="34"
              r="28"
              stroke="#38BDF8"
              strokeWidth="2.2"
              strokeDasharray="18 14 6 14"
              strokeLinecap="round"
              opacity="0.9"
            />
          </g>
        )}

        {/* Typing: pulsing radar / listening sound-wave arcs on both sides */}
        {mood === "typing" && (
          <g>
            <path
              d="M7 29C4.5 32 4.5 38 7 41"
              stroke="#38BDF8"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="mb-mascot-wave"
            />
            <path
              d="M57 29C59.5 32 59.5 38 57 41"
              stroke="#38BDF8"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="mb-mascot-wave"
            />
          </g>
        )}

        {/* Answering: celebratory sparkles */}
        {mood === "answering" && (
          <g>
            <path
              d="M10 15L11.6 18.4L15 20L11.6 21.6L10 25L8.4 21.6L5 20L8.4 18.4L10 15Z"
              fill="#FBBF24"
              className="mb-mascot-sparkle"
            />
            <path
              d="M54 14L55.3 16.7L58 18L55.3 19.3L54 22L52.7 19.3L50 18L52.7 16.7L54 14Z"
              fill="#34D399"
              className="mb-mascot-sparkle"
              style={{ animationDelay: "0.3s" }}
            />
          </g>
        )}

        {/* Cooldown: gentle cooling steam puffs above helmet */}
        {mood === "cooldown" && (
          <g>
            <circle
              cx="24"
              cy="10"
              r="2.4"
              fill="#FBBF24"
              opacity="0.7"
              className="mb-mascot-steam"
            />
            <circle
              cx="40"
              cy="9"
              r="2"
              fill="#F59E0B"
              opacity="0.65"
              className="mb-mascot-steam"
              style={{ animationDelay: "0.7s" }}
            />
          </g>
        )}

        {/* Hiding: playful motion speed lines trailing behind the sprinting mascot */}
        {mood === "hiding" && (
          <g stroke="#93C5FD" strokeWidth="2.2" strokeLinecap="round" opacity="0.9">
            <path d="M1 24H10" />
            <path d="M-2 33H8" />
            <path d="M2 42H10" />
          </g>
        )}

        {/* Main animated helmet-pod head */}
        <g className={bodyAnimClass}>
          {/* Antenna stalk & glowing telemetry beacon */}
          <path
            d="M32 10V16"
            stroke="#93C5FD"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle
            cx="32"
            cy="9"
            r={mood === "thinking" || mood === "typing" ? 3.8 : 3.2}
            fill={beaconColor}
          />
          <circle cx="31" cy="8" r="1.1" fill="#FFFFFF" opacity="0.85" />

          {/* Side aerodynamic ear-pods / intake vents */}
          <rect
            x="9"
            y="29"
            width="6"
            height="13"
            rx="3"
            fill="#1E40AF"
            stroke="#93C5FD"
            strokeWidth="1.2"
          />
          <rect
            x="49"
            y="29"
            width="6"
            height="13"
            rx="3"
            fill="#1E40AF"
            stroke="#93C5FD"
            strokeWidth="1.2"
          />

          {/* Main motorsport helmet shell */}
          <rect
            x="13"
            y="16"
            width="38"
            height="36"
            rx="16"
            fill={`url(#${shellGradId})`}
            stroke="#93C5FD"
            strokeOpacity="0.45"
            strokeWidth="1.4"
          />

          {/* Racing gloss highlight stripe on helmet crown */}
          <path
            d="M24 20.5C27.5 18.8 36.5 18.8 40 20.5"
            stroke="#FFFFFF"
            strokeOpacity="0.48"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Dark carbon-glass visor */}
          <rect
            x="17"
            y="25"
            width="30"
            height="19"
            rx="9.5"
            fill={`url(#${visorGradId})`}
            stroke="#334155"
            strokeWidth="1.2"
          />

          {/* Visor inner glass sheen */}
          <path
            d="M21 28.2C24 26.8 29 26.5 34 26.8"
            stroke="#FFFFFF"
            strokeOpacity="0.16"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* Situational LED Eyes & Mouth Expression inside visor */}
          {mood === "thinking" ? (
            <g>
              {/* Scanning diagnostic visor bar */}
              <g className="mb-mascot-scan">
                <rect
                  x="26"
                  y="30.5"
                  width="12"
                  height="4.4"
                  rx="2.2"
                  fill="#38BDF8"
                />
                <rect
                  x="28.5"
                  y="31.4"
                  width="7"
                  height="2.4"
                  rx="1.2"
                  fill="#E0F2FE"
                />
              </g>
              {/* Equalizer dots */}
              <circle cx="26" cy="39.2" r="1.4" fill="#60A5FA" opacity="0.9" />
              <circle cx="32" cy="39.2" r="1.8" fill="#38BDF8" />
              <circle cx="38" cy="39.2" r="1.4" fill="#60A5FA" opacity="0.9" />
            </g>
          ) : mood === "answering" ? (
            <g>
              {/* Happy upturned ^ ^ LED headlight eyes */}
              <path
                d="M22.5 34.5C23.5 31.2 27.5 31.2 28.5 34.5"
                stroke="#34D399"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M35.5 34.5C36.5 31.2 40.5 31.2 41.5 34.5"
                stroke="#34D399"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              {/* Joyful glowing smile */}
              <path
                d="M27.5 38.2C29.5 40.8 34.5 40.8 36.5 38.2"
                stroke="#A7F3D0"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          ) : mood === "cooldown" ? (
            <g>
              {/* Sleepy / recharging half-lidded amber LED eyes */}
              <path
                d="M22.5 33.5H28.5"
                stroke="#FBBF24"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M35.5 33.5H41.5"
                stroke="#FBBF24"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              {/* Small recharge dash mouth */}
              <path
                d="M29 39.2H35"
                stroke="#F59E0B"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.85"
              />
            </g>
          ) : mood === "typing" ? (
            <g>
              {/* Attentive wide tracking eyes */}
              <g className="mb-mascot-eye-track">
                <circle cx="25.5" cy="33" r="3.1" fill="#38BDF8" />
                <circle cx="26.5" cy="32" r="1.1" fill="#FFFFFF" />
                <circle cx="38.5" cy="33" r="3.1" fill="#38BDF8" />
                <circle cx="39.5" cy="32" r="1.1" fill="#FFFFFF" />
              </g>
              {/* Attentive little 'o' / perked smile */}
              <rect
                x="29.5"
                y="38"
                width="5"
                height="2.4"
                rx="1.2"
                fill="#7DD3FC"
              />
            </g>
          ) : mood === "hiding" ? (
            <g>
              {/* Sprinting eyes darting right toward the hiding corner */}
              <circle cx="27.5" cy="32.5" r="2.9" fill="#38BDF8" />
              <circle cx="28.6" cy="31.7" r="1.1" fill="#FFFFFF" />
              <circle cx="40.2" cy="32.5" r="2.9" fill="#38BDF8" />
              <circle cx="41.3" cy="31.7" r="1.1" fill="#FFFFFF" />
              {/* Playful little 'o' sprint mouth */}
              <circle cx="33.5" cy="39" r="1.9" fill="#7DD3FC" />
            </g>
          ) : mood === "peeking" ? (
            <g>
              {/* Curious eyes peeking left out from the right screen edge */}
              <g className="mb-mascot-blink">
                <circle cx="23.2" cy="33" r="2.9" fill="#60A5FA" />
                <circle cx="22.3" cy="32.1" r="1.1" fill="#FFFFFF" />
                <circle cx="35.8" cy="33" r="2.9" fill="#60A5FA" />
                <circle cx="34.9" cy="32.1" r="1.1" fill="#FFFFFF" />
              </g>
              <path
                d="M27.5 38.8C29.3 40.1 32 40.1 33.8 38.8"
                stroke="#93C5FD"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g>
              {/* Idle / Locked friendly blinking LED headlight eyes */}
              <g className="mb-mascot-blink">
                <rect
                  x="22.8"
                  y="30.2"
                  width="5.2"
                  height="5.6"
                  rx="2.6"
                  fill={mood === "locked" ? "#FBBF24" : "#60A5FA"}
                />
                <circle cx="24.5" cy="31.8" r="1.1" fill="#FFFFFF" />
                <rect
                  x="36"
                  y="30.2"
                  width="5.2"
                  height="5.6"
                  rx="2.6"
                  fill={mood === "locked" ? "#FBBF24" : "#60A5FA"}
                />
                <circle cx="37.7" cy="31.8" r="1.1" fill="#FFFFFF" />
              </g>
              {/* Gentle smile arc */}
              <path
                d="M28.5 38.6C30.3 40.3 33.7 40.3 35.5 38.6"
                stroke={mood === "locked" ? "#FDE68A" : "#93C5FD"}
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Subtle chin grille indicator */}
          <rect
            x="27"
            y="47"
            width="10"
            height="2"
            rx="1"
            fill="#93C5FD"
            opacity="0.55"
          />
        </g>

        {/* Locked badge overlay for guest teaser */}
        {mood === "locked" && (
          <g transform="translate(43 42)">
            <circle
              cx="8"
              cy="8"
              r="8.5"
              fill="#0F172A"
              stroke="#FBBF24"
              strokeWidth="1.5"
            />
            <rect x="4.8" y="7.5" width="6.4" height="5" rx="1.2" fill="#FBBF24" />
            <path
              d="M6 7.5V6C6 4.9 6.9 4 8 4C9.1 4 10 4.9 10 6V7.5"
              stroke="#FBBF24"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>
        )}
      </svg>
    </span>
  );
}

export interface AiRunnerMascotProps {
  direction?: "right" | "left";
  locked?: boolean;
  className?: string;
}

/**
 * Full-body articulated sprinting MotorBay AI Mascot ("Rev").
 * Used when detaching from the "Ask MotorBay Assistant" button to run toward
 * the bottom-right hiding corner (`direction="right"`) and running back (`direction="left"`).
 */
export function AiRunnerMascot({
  direction = "right",
  locked = false,
  className = "",
}: AiRunnerMascotProps) {
  const uid = useId().replace(/:/g, "");
  const shellGradId = `mb-run-shell-${uid}`;
  const visorGradId = `mb-run-visor-${uid}`;
  const suitGradId = `mb-run-suit-${uid}`;
  const bootGradId = `mb-run-boot-${uid}`;
  const glowGradId = `mb-run-glow-${uid}`;

  const isReturning = direction === "left";
  const accentColor = locked
    ? "#FBBF24"
    : isReturning
      ? "#34D399"
      : "#38BDF8";
  const secondaryAccent = locked
    ? "#FDE68A"
    : isReturning
      ? "#A7F3D0"
      : "#7DD3FC";
  const beaconColor = locked
    ? "#FBBF24"
    : isReturning
      ? "#10B981"
      : "#38BDF8";

  return (
    <span
      data-testid="ai-runner-mascot"
      data-direction={direction}
      data-locked={locked ? "true" : "false"}
      aria-hidden="true"
      className={`relative inline-flex h-[56px] w-[60px] shrink-0 items-center justify-center select-none leading-none ${className}`}
    >
      <svg
        viewBox="0 0 96 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`block h-full w-full overflow-visible ${
          isReturning ? "-scale-x-100" : ""
        }`}
      >
        <defs>
          <linearGradient
            id={shellGradId}
            x1="36"
            y1="14"
            x2="70"
            y2="48"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient
            id={visorGradId}
            x1="41"
            y1="22"
            x2="70"
            y2="40"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient
            id={suitGradId}
            x1="44"
            y1="47"
            x2="59"
            y2="64"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient
            id={bootGradId}
            x1="44"
            y1="73"
            x2="58"
            y2="82"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <radialGradient id={glowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.38" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ambient aura for crisp silhouette on both light & dark backgrounds */}
        <circle cx="53" cy="46" r="34" fill={`url(#${glowGradId})`} />

        {/* Dynamic ground shadow pulsing with double-step flight phase */}
        <ellipse
          cx="53"
          cy="84.8"
          rx="16.5"
          ry="2.6"
          fill="#0F172A"
          opacity="0.24"
          className="mb-runner-shadow"
        />

        {/* Aerodynamic speed lines trailing behind */}
        <g strokeLinecap="round">
          <path
            d="M8 31H21"
            stroke="#93C5FD"
            strokeWidth="2.1"
            className="mb-runner-speedline"
          />
          <path
            d="M4 45H19"
            stroke={accentColor}
            strokeWidth="2.2"
            className="mb-runner-speedline"
            style={{ animationDelay: "0.09s" }}
          />
          <path
            d="M10 58H22"
            stroke="#93C5FD"
            strokeWidth="1.9"
            className="mb-runner-speedline"
            style={{ animationDelay: "0.18s" }}
          />
        </g>

        {/* Animated turbo / dust puffs kicking up behind heels */}
        <g>
          <g className="mb-runner-puff-1">
            <circle cx="28" cy="79" r="3.8" fill="#DBEAFE" opacity="0.88" />
            <circle cx="24.2" cy="77.5" r="2.7" fill="#93C5FD" opacity="0.85" />
            <circle cx="29.8" cy="80.2" r="1.6" fill={accentColor} opacity="0.9" />
          </g>
          <g className="mb-runner-puff-2">
            <circle cx="21" cy="75.5" r="3.2" fill="#E0F2FE" opacity="0.8" />
            <circle cx="17.8" cy="74.2" r="2.2" fill="#93C5FD" opacity="0.75" />
          </g>
          <g className="mb-runner-puff-3">
            <circle cx="24.5" cy="81.5" r="2.6" fill="#DBEAFE" opacity="0.82" />
            <circle cx="21.5" cy="80.5" r="1.5" fill={accentColor} opacity="0.85" />
          </g>
        </g>

        {/* Main forward-leaning & bobbing character sprint rig (pivot: 52px 58px) */}
        <g className="mb-runner-rig">
          {/* 1. FAR / BACK ARM (shoulder pivot: 55px 51.5px) */}
          <g className="mb-runner-arm-back">
            <path
              d="M55 51.5L53.5 58.8L61.2 57.8"
              stroke="#0F172A"
              strokeWidth="4.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx="62"
              cy="57.6"
              r="3.4"
              fill="#1E40AF"
              stroke="#60A5FA"
              strokeOpacity="0.55"
              strokeWidth="0.9"
            />
          </g>

          {/* 2. FAR / BACK LEG (hip pivot: 53px 64px) */}
          <g className="mb-runner-leg-back">
            <path
              d="M53 64L54.6 70.5L52.5 76"
              stroke="#0F172A"
              strokeWidth="4.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g className="mb-runner-foot-back">
              <path
                d="M49.5 74.6C49.5 73.8 50.2 73.2 51.2 73.2H54.8C55.7 73.2 56.4 73.8 56.8 74.7L57.6 76.2L60.2 77.2C61.4 77.7 62 78.7 61.8 79.8C61.6 80.6 60.8 81 59.8 81H49.8C48.8 81 48.2 80.3 48.4 79.3L49.5 74.6Z"
                fill="#1E3A8A"
                stroke="#60A5FA"
                strokeOpacity="0.5"
                strokeWidth="1"
              />
              <rect
                x="48.5"
                y="79.6"
                width="13.2"
                height="1.8"
                rx="0.9"
                fill="#0F172A"
              />
            </g>
          </g>

          {/* Dark carbon pelvis under-chassis */}
          <ellipse cx="51" cy="63.8" rx="5.6" ry="2.8" fill="#0F172A" />

          {/* 3. NEAR / FRONT LEG (hip pivot: 48.5px 64.5px) */}
          <g className="mb-runner-leg-front">
            <path
              d="M48.5 64.5L50.2 71.2L48.2 76.5"
              stroke="#1E293B"
              strokeWidth="5.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M48.5 64.5L50.2 71.2"
              stroke="#64748B"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <circle
              cx="50.4"
              cy="71.2"
              r="2.1"
              fill="#2563EB"
              stroke="#93C5FD"
              strokeWidth="0.8"
            />
            <g className="mb-runner-foot-front">
              <path
                d="M45 75.1C45 74.2 45.8 73.5 46.8 73.5H50.6C51.6 73.5 52.4 74.2 52.8 75.1L53.6 76.6L56.6 77.7C57.9 78.2 58.6 79.3 58.3 80.5C58.1 81.3 57.3 81.8 56.2 81.8H45.4C44.3 81.8 43.7 81 43.9 79.9L45 75.1Z"
                fill={`url(#${bootGradId})`}
                stroke="#93C5FD"
                strokeOpacity="0.75"
                strokeWidth="1.1"
              />
              <path
                d="M53.2 77.7L56.3 78.8"
                stroke="#FFFFFF"
                strokeOpacity="0.52"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <rect
                x="44"
                y="80.3"
                width="14.2"
                height="1.9"
                rx="0.95"
                fill="#0F172A"
              />
              <rect
                x="46"
                y="81.6"
                width="9.5"
                height="1.1"
                rx="0.55"
                fill={accentColor}
              />
            </g>
          </g>

          {/* 4. SLEEK RACE-SUIT TORSO POD */}
          <g>
            <ellipse cx="51.5" cy="48.2" rx="7.2" ry="2.4" fill="#0F172A" />
            <path
              d="M44 49.2C44 48.1 45 47.5 46.5 47.5H56.5C58 47.5 59 48.1 59 49.2L57.8 61.5C57.5 63.3 55.8 64.5 53.8 64.5H49.2C47.2 64.5 45.5 63.3 45.2 61.5L44 49.2Z"
              fill={`url(#${suitGradId})`}
              stroke="#2563EB"
              strokeWidth="1.3"
            />
            <path
              d="M44.5 52H58.5"
              stroke="#2563EB"
              strokeWidth="1.7"
              strokeOpacity="0.85"
            />
            <rect
              x="45.2"
              y="60.2"
              width="12.6"
              height="3.5"
              rx="1.75"
              fill="#1D4ED8"
              stroke="#93C5FD"
              strokeOpacity="0.55"
              strokeWidth="0.9"
            />
            <circle
              cx="53.2"
              cy="55.4"
              r="3.3"
              fill="#0F172A"
              stroke="#93C5FD"
              strokeWidth="0.9"
            />
            <circle
              cx="53.2"
              cy="55.4"
              r="1.95"
              fill={accentColor}
              className="mb-runner-core"
            />
            <circle cx="52.6" cy="54.8" r="0.65" fill="#FFFFFF" />
          </g>

          {/* 5. 3/4-RIGHT EXPRESSIVE MOTORSPORT HELMET HEAD (neck pivot: 51.5px 48px) */}
          <g className="mb-runner-head">
            <path
              d="M52 15.5L49.5 10"
              stroke="#93C5FD"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="49" cy="9.2" r="3.2" fill={beaconColor} />
            <circle cx="48.1" cy="8.3" r="1.05" fill="#FFFFFF" opacity="0.9" />

            <rect
              x="69.2"
              y="26.5"
              width="4.4"
              height="11"
              rx="2.2"
              fill="#1E40AF"
              stroke="#93C5FD"
              strokeWidth="1.1"
            />

            <rect
              x="34"
              y="14.5"
              width="38"
              height="34"
              rx="16"
              fill={`url(#${shellGradId})`}
              stroke="#93C5FD"
              strokeOpacity="0.55"
              strokeWidth="1.4"
            />

            <path
              d="M43 19C47.5 17.1 57.5 17.1 62.5 19.3"
              stroke="#FFFFFF"
              strokeOpacity="0.5"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            <rect
              x="41"
              y="23"
              width="29"
              height="18"
              rx="9"
              fill={`url(#${visorGradId})`}
              stroke="#334155"
              strokeWidth="1.2"
            />

            <path
              d="M45.5 26C49 24.7 55 24.5 60.5 25"
              stroke="#FFFFFF"
              strokeOpacity="0.18"
              strokeWidth="1.6"
              strokeLinecap="round"
            />

            <g className="mb-runner-eyes">
              {isReturning && !locked ? (
                <>
                  <path
                    d="M47.8 32C48.8 29.2 52.2 29.2 53.2 32"
                    stroke={accentColor}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M59.4 32C60.3 29.4 63.5 29.4 64.4 32"
                    stroke={accentColor}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </>
              ) : (
                <>
                  <rect
                    x="47.8"
                    y="27.8"
                    width="5.2"
                    height="5.8"
                    rx="2.6"
                    fill={accentColor}
                  />
                  <circle cx="51" cy="29.5" r="1.1" fill="#FFFFFF" />
                  <rect
                    x="59.6"
                    y="28"
                    width="4.7"
                    height="5.6"
                    rx="2.35"
                    fill={accentColor}
                  />
                  <circle cx="62.4" cy="29.6" r="1.05" fill="#FFFFFF" />
                </>
              )}
            </g>

            <path
              d="M53.5 36.6C55.3 38.3 58.5 38.3 60.2 36.5"
              stroke={secondaryAccent}
              strokeWidth="1.95"
              strokeLinecap="round"
            />

            <rect
              x="31.4"
              y="27"
              width="6.2"
              height="12.4"
              rx="3.1"
              fill="#1E40AF"
              stroke="#93C5FD"
              strokeWidth="1.2"
            />
            <path
              d="M34.5 30V36.4"
              stroke="#60A5FA"
              strokeWidth="1.2"
              strokeLinecap="round"
            />

            <rect
              x="52"
              y="44.2"
              width="9"
              height="1.8"
              rx="0.9"
              fill="#93C5FD"
              opacity="0.6"
            />
          </g>

          {/* 6. NEAR / FRONT ARM (shoulder pivot: 46.5px 52.5px) */}
          <g className="mb-runner-arm-front">
            <circle
              cx="46.5"
              cy="52.5"
              r="3.5"
              fill="#2563EB"
              stroke="#93C5FD"
              strokeWidth="1"
            />
            <path
              d="M46.5 52.5L44.2 60.2L53.2 59.2"
              stroke="#1E293B"
              strokeWidth="4.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M46.5 52.5L44.2 60.2"
              stroke="#64748B"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <rect
              x="49.8"
              y="56.6"
              width="3.6"
              height="5.2"
              rx="1.5"
              transform="rotate(-7 49.8 56.6)"
              fill="#2563EB"
              stroke="#93C5FD"
              strokeWidth="0.8"
            />
            <circle
              cx="54.5"
              cy="59"
              r="3.6"
              fill="#0F172A"
              stroke="#93C5FD"
              strokeOpacity="0.7"
              strokeWidth="1"
            />
            <path
              d="M53.3 57.3C54.2 56.7 55.4 56.8 56.1 57.5"
              stroke="#60A5FA"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </g>
        </g>
      </svg>
    </span>
  );
}

export interface AiCornerPeekMascotProps {
  entering?: boolean;
  locked?: boolean;
  className?: string;
}

/**
 * Corner-hiding MotorBay AI Mascot ("Rev") anchored 0px flush at `bottom: 0`.
 * Both 3-fingered segmented robotic gloved hands grip the bottom screen ledge
 * while the helmet peeks out strictly down to eye level (`y = 62` clip plane).
 */
export function AiCornerPeekMascot({
  entering = false,
  locked = false,
  className = "",
}: AiCornerPeekMascotProps) {
  const uid = useId().replace(/:/g, "");
  const shellGradId = `mb-peek-shell-${uid}`;
  const visorGradId = `mb-peek-visor-${uid}`;
  const knuckleGradId = `mb-peek-knuckle-${uid}`;
  const glowGradId = `mb-peek-glow-${uid}`;
  const ledgeClipId = `mb-peek-clip-${uid}`;

  const eyeColor = locked ? "#FBBF24" : "#38BDF8";
  const beaconColor = locked ? "#FBBF24" : "#60A5FA";

  return (
    <span
      data-testid="ai-mascot"
      data-mood="peeking"
      data-entering={entering ? "true" : "false"}
      aria-hidden="true"
      className={`mb-peek-root relative inline-flex h-[38px] w-[72px] shrink-0 items-end justify-center select-none leading-none ${className}`}
    >
      <svg
        viewBox="0 0 116 62"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="block h-full w-full overflow-visible"
      >
        <defs>
          <clipPath id={ledgeClipId}>
            <rect x="-12" y="-24" width="140" height="86" />
          </clipPath>

          <linearGradient
            id={shellGradId}
            x1="34"
            y1="28"
            x2="82"
            y2="74"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>

          <linearGradient
            id={visorGradId}
            x1="38"
            y1="43"
            x2="78"
            y2="68"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>

          <linearGradient
            id={knuckleGradId}
            x1="0"
            y1="48"
            x2="0"
            y2="62"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="38%" stopColor="#2563EB" />
            <stop offset="62%" stopColor="#1D4ED8" />
            <stop offset="64%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>

          <radialGradient id={glowGradId} cx="50%" cy="100%" r="60%">
            <stop offset="0%" stopColor={eyeColor} stopOpacity="0.34" />
            <stop offset="100%" stopColor={eyeColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        <g clipPath={`url(#${ledgeClipId})`}>
          {/* Soft ambient glow emerging from the bottom ledge */}
          <ellipse cx="58" cy="62" rx="48" ry="34" fill={`url(#${glowGradId})`} />

          {/* PEEKING HEAD ASSEMBLY (clipped cleanly right below eye level at y = 62) */}
          <g className={entering ? "mb-peek-head-enter" : ""}>
            <g className="mb-peek-head-hover">
              <g className="mb-peek-head-breathe">
                <path
                  d="M58 20.5V28.5"
                  stroke="#93C5FD"
                  strokeWidth="3.1"
                  strokeLinecap="round"
                />
                <circle cx="58" cy="17.5" r="4.2" fill={beaconColor} />
                <circle
                  cx="56.7"
                  cy="16.2"
                  r="1.4"
                  fill="#FFFFFF"
                  opacity="0.88"
                />

                <rect
                  x="28.5"
                  y="46.5"
                  width="6.8"
                  height="18"
                  rx="3.4"
                  fill="#1E40AF"
                  stroke="#93C5FD"
                  strokeWidth="1.3"
                />
                <rect
                  x="80.7"
                  y="46.5"
                  width="6.8"
                  height="18"
                  rx="3.4"
                  fill="#1E40AF"
                  stroke="#93C5FD"
                  strokeWidth="1.3"
                />

                <rect
                  x="33"
                  y="28"
                  width="50"
                  height="48"
                  rx="22"
                  fill={`url(#${shellGradId})`}
                  stroke="#93C5FD"
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                />

                <path
                  d="M46.5 33.8C51.5 31.5 64.5 31.5 69.5 33.8"
                  stroke="#FFFFFF"
                  strokeOpacity="0.5"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />

                <rect
                  x="38.5"
                  y="43"
                  width="39"
                  height="26"
                  rx="12.5"
                  fill={`url(#${visorGradId})`}
                  stroke="#334155"
                  strokeWidth="1.4"
                />

                <path
                  d="M44 47.2C48.5 45.4 55.5 45 62.5 45.5"
                  stroke="#FFFFFF"
                  strokeOpacity="0.18"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />

                {/* GLOWING LED HEADLIGHT EYES AT EYE LEVEL */}
                <g className="mb-peek-eye-glance">
                  <g className="mb-peek-eye-curious">
                    <g className="mb-peek-eye-blink">
                      <rect
                        x="45.6"
                        y="51.5"
                        width="7"
                        height="7.8"
                        rx="3.5"
                        fill={eyeColor}
                      />
                      <circle cx="47.8" cy="53.7" r="1.45" fill="#FFFFFF" />

                      <rect
                        x="63.4"
                        y="51.5"
                        width="7"
                        height="7.8"
                        rx="3.5"
                        fill={eyeColor}
                      />
                      <circle cx="65.6" cy="53.7" r="1.45" fill="#FFFFFF" />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>

          {/* FOREGROUND LEFT 3-FINGERED ROBOTIC HAND GRIPPING CORNER LEDGE */}
          <g className={entering ? "mb-peek-hand-enter-left" : ""}>
            <g className="mb-peek-hand-grip">
              <ellipse
                cx="16.5"
                cy="61"
                rx="11.2"
                ry="2.2"
                fill="#020617"
                opacity="0.42"
              />
              <rect
                x="8.2"
                y="54.5"
                width="16.6"
                height="8"
                rx="4"
                fill="#1E3A8A"
                stroke="#60A5FA"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <rect
                x="7.5"
                y="50.2"
                width="6"
                height="11.3"
                rx="3"
                fill={`url(#${knuckleGradId})`}
                stroke="#93C5FD"
                strokeOpacity="0.7"
                strokeWidth="1.05"
              />
              <path
                d="M9.1 51.8H11.9"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
              <path
                d="M8.1 55.8H12.9"
                stroke="#020617"
                strokeOpacity="0.75"
                strokeWidth="1"
              />
              <rect
                x="19.5"
                y="49.8"
                width="6"
                height="11.7"
                rx="3"
                fill={`url(#${knuckleGradId})`}
                stroke="#93C5FD"
                strokeOpacity="0.7"
                strokeWidth="1.05"
              />
              <path
                d="M21.1 51.4H23.9"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
              <path
                d="M20.1 55.6H24.9"
                stroke="#020617"
                strokeOpacity="0.75"
                strokeWidth="1"
              />
              <rect
                x="13.3"
                y="48.6"
                width="6.4"
                height="13"
                rx="3.2"
                fill={`url(#${knuckleGradId})`}
                stroke="#93C5FD"
                strokeOpacity="0.82"
                strokeWidth="1.1"
              />
              <path
                d="M15 50.3H18"
                stroke="#FFFFFF"
                strokeOpacity="0.65"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <path
                d="M13.9 55.2H19.1"
                stroke="#020617"
                strokeOpacity="0.75"
                strokeWidth="1"
              />
            </g>
          </g>

          {/* FOREGROUND RIGHT 3-FINGERED ROBOTIC HAND GRIPPING CORNER LEDGE */}
          <g className={entering ? "mb-peek-hand-enter-right" : ""}>
            <g className="mb-peek-hand-grip">
              <ellipse
                cx="99.5"
                cy="61"
                rx="11.2"
                ry="2.2"
                fill="#020617"
                opacity="0.42"
              />
              <rect
                x="91.2"
                y="54.5"
                width="16.6"
                height="8"
                rx="4"
                fill="#1E3A8A"
                stroke="#60A5FA"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <rect
                x="90.5"
                y="49.8"
                width="6"
                height="11.7"
                rx="3"
                fill={`url(#${knuckleGradId})`}
                stroke="#93C5FD"
                strokeOpacity="0.7"
                strokeWidth="1.05"
              />
              <path
                d="M92.1 51.4H94.9"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
              <path
                d="M91.1 55.6H95.9"
                stroke="#020617"
                strokeOpacity="0.75"
                strokeWidth="1"
              />
              <rect
                x="102.5"
                y="50.2"
                width="6"
                height="11.3"
                rx="3"
                fill={`url(#${knuckleGradId})`}
                stroke="#93C5FD"
                strokeOpacity="0.7"
                strokeWidth="1.05"
              />
              <path
                d="M104.1 51.8H106.9"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
              <path
                d="M103.1 55.8H107.9"
                stroke="#020617"
                strokeOpacity="0.75"
                strokeWidth="1"
              />
              <rect
                x="96.3"
                y="48.6"
                width="6.4"
                height="13"
                rx="3.2"
                fill={`url(#${knuckleGradId})`}
                stroke="#93C5FD"
                strokeOpacity="0.82"
                strokeWidth="1.1"
              />
              <path
                d="M98 50.3H101"
                stroke="#FFFFFF"
                strokeOpacity="0.65"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <path
                d="M96.9 55.2H102.1"
                stroke="#020617"
                strokeOpacity="0.75"
                strokeWidth="1"
              />
            </g>
          </g>
        </g>
      </svg>
    </span>
  );
}
