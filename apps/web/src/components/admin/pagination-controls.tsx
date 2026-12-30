"use client";

import type { ListingsPaginationDto } from "@repo/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "@/providers/auth-provider";

interface PaginationControlsProps {
  pagination: ListingsPaginationDto;
  onPageChange: (nextPage: number) => void;
  disabled?: boolean;
}

export function PaginationControls({
  pagination,
  onPageChange,
  disabled = false,
}: PaginationControlsProps) {
  const { dict, fmt } = useI18n();
  const { total, page, limit, totalPages } = pagination;
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] px-5 py-3.5 text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
      <p className="tabular-nums">
        {fmt(dict.common.showingOf, {
          shown: `${start}–${end}`,
          total,
        })}
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#334155]"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          {dict.common.previous}
        </button>
        <span className="px-2 font-medium tabular-nums text-[#334155] dark:text-[#CBD5E1]">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#334155]"
        >
          {dict.common.next}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

