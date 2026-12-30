import { useId } from "react";

export interface MotorBayMarkProps {
  className?: string;
}

/**
 * Bespoke MotorBay brand emblem matching `src/app/icon.svg`.
 * Uses `useId()` so multiple instances on one page never collide on gradient IDs.
 */
export function MotorBayMark({ className = "h-10 w-10" }: MotorBayMarkProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  const bgId = `mb-mark-bg-${uid}`;
  const cutoutId = `mb-mark-cutout-${uid}`;
  const rimId = `mb-mark-rim-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient
          id={cutoutId}
          x1="16"
          y1="18"
          x2="48"
          y2="44"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1E40AF" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient
          id={rimId}
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${bgId})`} />
      <rect
        x="0.6"
        y="0.6"
        width="62.8"
        height="62.8"
        rx="13.4"
        stroke={`url(#${rimId})`}
        strokeWidth="1.2"
      />
      <path
        d="M21 15.5H43C45.6 15.5 47.7 17.1 48.7 19.6L51.2 27.5H52.5C54.5 27.5 56 29.1 56 31.1V41C56 42.6 54.7 43.8 53 43.8V47C53 48.4 51.9 49.5 50.5 49.5H46.5C45.1 49.5 44 48.4 44 47V43.8H20V47C20 48.4 18.9 49.5 17.5 49.5H13.5C12.1 49.5 11 48.4 11 47V43.8C9.3 43.8 8 42.6 8 41V31.1C8 29.1 9.5 27.5 11.5 27.5H12.8L15.3 19.6C16.3 17.1 18.4 15.5 21 15.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M21.8 19.5H42.2C43.1 19.5 43.9 20.1 44.2 21L46.4 27.2C46.7 28 46.1 28.8 45.2 28.8H18.8C17.9 28.8 17.3 28 17.6 27.2L19.8 21C20.1 20.1 20.9 19.5 21.8 19.5Z"
        fill={`url(#${cutoutId})`}
      />
      <path
        d="M12.2 32.8C12.2 32.2 12.7 31.8 13.3 31.9L19.6 33.1C20.1 33.2 20.4 33.7 20.3 34.2L19.8 36.7C19.7 37.2 19.2 37.5 18.7 37.4L12.9 36.6C12.5 36.5 12.2 36.1 12.2 35.7V32.8Z"
        fill={`url(#${cutoutId})`}
      />
      <path
        d="M51.8 32.8C51.8 32.2 51.3 31.8 50.7 31.9L44.4 33.1C43.9 33.2 43.6 33.7 43.7 34.2L44.2 36.7C44.3 37.2 44.8 37.5 45.3 37.4L51.1 36.6C51.5 36.5 51.8 36.1 51.8 35.7V32.8Z"
        fill={`url(#${cutoutId})`}
      />
      <path
        d="M24 34C24 33.6 24.3 33.3 24.7 33.3H27.3L32 37.2L36.7 33.3H39.3C39.7 33.3 40 33.6 40 34V39.9C40 40.3 39.7 40.6 39.3 40.6H37.2V37.2L32 40.6L26.8 37.2V40.6H24.7C24.3 40.6 24 40.3 24 39.9V34Z"
        fill={`url(#${cutoutId})`}
      />
    </svg>
  );
}
