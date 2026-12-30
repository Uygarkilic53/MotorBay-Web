"use client";

import { useState } from "react";
import { resolveBrandLogoUrl } from "@repo/shared";

interface BrandLogoProps {
  name: string;
  slug?: string;
  logoUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps["size"]>, string> = {
  xs: "h-5 w-5 rounded-md p-0.5 text-[9px]",
  sm: "h-7 w-7 rounded-lg p-1 text-[10px]",
  md: "h-9 w-9 rounded-xl p-1.5 text-xs",
  lg: "h-11 w-11 rounded-xl p-1.5 text-sm",
};

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]!.charAt(0)}${parts[1]!.charAt(0)}`.toUpperCase();
}

export function BrandLogo({
  name,
  slug,
  logoUrl,
  size = "sm",
  className = "",
}: BrandLogoProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const resolvedUrl = resolveBrandLogoUrl(slug || name, logoUrl);
  const showImage = Boolean(resolvedUrl) && failedUrl !== resolvedUrl;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E2E8F0] bg-[#FFFFFF] shadow-2xs dark:border-[#334155] dark:bg-[#F8FAFC] ${SIZE_CLASSES[size]} ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolvedUrl}
          alt={`${name} logo`}
          loading="lazy"
          decoding="async"
          data-testid="brand-logo-img"
          onError={() => setFailedUrl(resolvedUrl)}
          className="h-full w-full object-contain"
        />
      ) : (
        <span
          data-testid="brand-logo-fallback"
          aria-hidden="true"
          className="font-display font-extrabold tracking-tight text-[#2563EB]"
        >
          {getInitials(name)}
        </span>
      )}
    </span>
  );
}
