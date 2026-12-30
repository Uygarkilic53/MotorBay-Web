import { useId } from "react";

export type LoadingSpinnerSize = "xs" | "sm" | "md" | "lg" | "xl";
export type LoadingSpinnerVariant = "inline" | "section" | "page" | "overlay";
export type LoadingSpinnerTone = "brand" | "inverse";

export interface LoadingSpinnerProps {
  /** Visual size preset. Defaults based on variant: sm (inline), md (section), lg (page/overlay). */
  size?: LoadingSpinnerSize;
  /** Layout preset for inline controls, cards/sections, full pages, or blocking overlays. */
  variant?: LoadingSpinnerVariant;
  /** Color theme for the icon and orbital ring. Use "inverse" on solid blue/dark buttons. */
  tone?: LoadingSpinnerTone;
  /** Optional visible status label rendered alongside or below the spinner. */
  label?: string;
  /** Optional secondary helper text rendered below the label in section/page/overlay variants. */
  description?: string;
  /** Accessible screen-reader text used when no visible label is provided. */
  srLabel?: string;
  /** Additional classes applied to the outer container. */
  className?: string;
}

const DEFAULT_SIZE_BY_VARIANT: Record<LoadingSpinnerVariant, LoadingSpinnerSize> = {
  inline: "sm",
  section: "md",
  page: "lg",
  overlay: "lg",
};

const SIZE_STYLES: Record<
  LoadingSpinnerSize,
  {
    outerClass: string;
    iconClass: string;
    strokeWidth: number;
    labelClass: string;
    descriptionClass: string;
    showMicroArc: boolean;
  }
> = {
  xs: {
    outerClass: "h-5 w-5",
    iconClass: "h-[11px] w-[11px]",
    strokeWidth: 5,
    labelClass: "text-xs font-medium",
    descriptionClass: "text-xs",
    showMicroArc: false,
  },
  sm: {
    outerClass: "h-7 w-7",
    iconClass: "h-4 w-4",
    strokeWidth: 4.5,
    labelClass: "text-sm font-medium",
    descriptionClass: "text-xs",
    showMicroArc: false,
  },
  md: {
    outerClass: "h-12 w-12",
    iconClass: "h-7 w-7",
    strokeWidth: 3.5,
    labelClass: "text-sm font-semibold",
    descriptionClass: "text-xs",
    showMicroArc: true,
  },
  lg: {
    outerClass: "h-16 w-16",
    iconClass: "h-9 w-9",
    strokeWidth: 3,
    labelClass: "text-base font-semibold",
    descriptionClass: "text-sm",
    showMicroArc: true,
  },
  xl: {
    outerClass: "h-22 w-22",
    iconClass: "h-12 w-12",
    strokeWidth: 2.75,
    labelClass: "text-lg font-bold",
    descriptionClass: "text-sm",
    showMicroArc: true,
  },
};

function joinClasses(...parts: Array<string | undefined | false>): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * Branded MotorBay loading indicator built from the app icon (`src/app/icon.svg`)
 * framed inside a smooth orbital progress ring. Safe in both Server and Client Components.
 */
export function LoadingSpinner({
  size,
  variant = "inline",
  tone = "brand",
  label,
  description,
  srLabel = "Loading...",
  className,
}: LoadingSpinnerProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  const resolvedSize = size ?? DEFAULT_SIZE_BY_VARIANT[variant];
  const sizeConfig = SIZE_STYLES[resolvedSize];

  const bgId = `mb-bg-${uid}`;
  const cutoutId = `mb-cutout-${uid}`;
  const rimId = `mb-rim-${uid}`;
  const ringGradId = `mb-ring-${uid}`;

  const isInverse = tone === "inverse";

  const ringTrackClass = isInverse
    ? "text-white/25"
    : "text-[#2563EB]/15 dark:text-[#60A5FA]/20";

  const labelColorClass = isInverse
    ? "text-white"
    : "text-[#0F172A] dark:text-[#F8FAFC]";

  const inlineLabelColorClass = isInverse
    ? "text-current"
    : "text-[#475569] dark:text-[#CBD5E1]";

  const descriptionColorClass = isInverse
    ? "text-white/80"
    : "text-[#64748B] dark:text-[#94A3B8]";

  const artwork = (
    <span
      aria-hidden="true"
      className={joinClasses(
        "relative inline-flex shrink-0 items-center justify-center",
        sizeConfig.outerClass,
      )}
    >
      {/* Outer rotating orbital ring */}
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className="mb-spinner-orbit absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient
            id={ringGradId}
            x1="8"
            y1="8"
            x2="56"
            y2="56"
            gradientUnits="userSpaceOnUse"
          >
            {isInverse ? (
              <>
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="1" />
              </>
            )}
          </linearGradient>
        </defs>

        <circle
          cx="32"
          cy="32"
          r="29"
          stroke="currentColor"
          strokeWidth={sizeConfig.strokeWidth}
          className={ringTrackClass}
        />

        <circle
          cx="32"
          cy="32"
          r="29"
          stroke={`url(#${ringGradId})`}
          strokeWidth={sizeConfig.strokeWidth}
          strokeLinecap="round"
          strokeDasharray="68 182"
        />

        {sizeConfig.showMicroArc && (
          <circle
            cx="32"
            cy="32"
            r="29"
            stroke={isInverse ? "#FFFFFF" : "#3B82F6"}
            strokeOpacity="0.45"
            strokeWidth={sizeConfig.strokeWidth}
            strokeLinecap="round"
            strokeDasharray="10 182"
            strokeDashoffset="-112"
          />
        )}
      </svg>

      {/* Centered upright MotorBay app icon */}
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={joinClasses(
          "mb-spinner-breathe relative z-10 drop-shadow-[0_1px_2px_rgba(15,23,42,0.18)]",
          sizeConfig.iconClass,
        )}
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

        {isInverse ? (
          <>
            <rect
              width="64"
              height="64"
              rx="14"
              fill="#FFFFFF"
              fillOpacity="0.96"
            />
            <path
              d="M21 15.5H43C45.6 15.5 47.7 17.1 48.7 19.6L51.2 27.5H52.5C54.5 27.5 56 29.1 56 31.1V41C56 42.6 54.7 43.8 53 43.8V47C53 48.4 51.9 49.5 50.5 49.5H46.5C45.1 49.5 44 48.4 44 47V43.8H20V47C20 48.4 18.9 49.5 17.5 49.5H13.5C12.1 49.5 11 48.4 11 47V43.8C9.3 43.8 8 42.6 8 41V31.1C8 29.1 9.5 27.5 11.5 27.5H12.8L15.3 19.6C16.3 17.1 18.4 15.5 21 15.5Z"
              fill="#2563EB"
            />
            <path
              d="M21.8 19.5H42.2C43.1 19.5 43.9 20.1 44.2 21L46.4 27.2C46.7 28 46.1 28.8 45.2 28.8H18.8C17.9 28.8 17.3 28 17.6 27.2L19.8 21C20.1 20.1 20.9 19.5 21.8 19.5Z"
              fill="#FFFFFF"
            />
            <path
              d="M12.2 32.8C12.2 32.2 12.7 31.8 13.3 31.9L19.6 33.1C20.1 33.2 20.4 33.7 20.3 34.2L19.8 36.7C19.7 37.2 19.2 37.5 18.7 37.4L12.9 36.6C12.5 36.5 12.2 36.1 12.2 35.7V32.8Z"
              fill="#FFFFFF"
            />
            <path
              d="M51.8 32.8C51.8 32.2 51.3 31.8 50.7 31.9L44.4 33.1C43.9 33.2 43.6 33.7 43.7 34.2L44.2 36.7C44.3 37.2 44.8 37.5 45.3 37.4L51.1 36.6C51.5 36.5 51.8 36.1 51.8 35.7V32.8Z"
              fill="#FFFFFF"
            />
            <path
              d="M24 34C24 33.6 24.3 33.3 24.7 33.3H27.3L32 37.2L36.7 33.3H39.3C39.7 33.3 40 33.6 40 34V39.9C40 40.3 39.7 40.6 39.3 40.6H37.2V37.2L32 40.6L26.8 37.2V40.6H24.7C24.3 40.6 24 40.3 24 39.9V34Z"
              fill="#FFFFFF"
            />
          </>
        ) : (
          <>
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
          </>
        )}
      </svg>
    </span>
  );

  if (variant === "overlay") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={joinClasses(
          "fixed inset-0 z-50 flex items-center justify-center bg-[#F8FAFC]/80 p-4 backdrop-blur-sm dark:bg-[#0B1120]/80",
          className,
        )}
      >
        <div className="flex max-w-sm flex-col items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-8 py-7 text-center shadow-xl dark:border-[#334155] dark:bg-[#1E293B]">
          {artwork}
          {label ? (
            <div className="space-y-1">
              <p className={joinClasses(sizeConfig.labelClass, labelColorClass)}>
                {label}
              </p>
              {description && (
                <p
                  className={joinClasses(
                    sizeConfig.descriptionClass,
                    descriptionColorClass,
                  )}
                >
                  {description}
                </p>
              )}
            </div>
          ) : (
            <span className="sr-only">{srLabel}</span>
          )}
        </div>
      </div>
    );
  }

  if (variant === "page") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={joinClasses(
          "mx-auto flex min-h-[50vh] w-full max-w-5xl flex-col items-center justify-center gap-4 px-4 py-16 text-center",
          className,
        )}
      >
        {artwork}
        {label ? (
          <div className="space-y-1">
            <p className={joinClasses(sizeConfig.labelClass, labelColorClass)}>
              {label}
            </p>
            {description && (
              <p
                className={joinClasses(
                  sizeConfig.descriptionClass,
                  descriptionColorClass,
                )}
              >
                {description}
              </p>
            )}
          </div>
        ) : (
          <span className="sr-only">{srLabel}</span>
        )}
      </div>
    );
  }

  if (variant === "section") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={joinClasses(
          "flex flex-col items-center justify-center gap-3 py-10 text-center",
          className,
        )}
      >
        {artwork}
        {label ? (
          <div className="space-y-1">
            <p className={joinClasses(sizeConfig.labelClass, labelColorClass)}>
              {label}
            </p>
            {description && (
              <p
                className={joinClasses(
                  sizeConfig.descriptionClass,
                  descriptionColorClass,
                )}
              >
                {description}
              </p>
            )}
          </div>
        ) : (
          <span className="sr-only">{srLabel}</span>
        )}
      </div>
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={joinClasses("inline-flex items-center gap-2", className)}
    >
      {artwork}
      {label ? (
        <span
          className={joinClasses(sizeConfig.labelClass, inlineLabelColorClass)}
        >
          {label}
        </span>
      ) : (
        <span className="sr-only">{srLabel}</span>
      )}
    </span>
  );
}
