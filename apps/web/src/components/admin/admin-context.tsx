"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { UserRole, type AdminOverviewDto } from "@repo/shared";
import { adminApi } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";

interface AdminOverviewContextValue {
  overview: AdminOverviewDto | null;
  isLoadingOverview: boolean;
  refreshOverview: () => Promise<void>;
}

const AdminOverviewContext = createContext<AdminOverviewContextValue | null>(
  null,
);

export function AdminOverviewProvider({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const [overview, setOverview] = useState<AdminOverviewDto | null>(null);
  const [isLoadingOverview, setIsLoadingOverview] = useState(true);

  const refreshOverview = useCallback(async () => {
    if (!user || user.role !== UserRole.ADMIN) {
      return;
    }
    setIsLoadingOverview(true);
    try {
      const data = await adminApi.overview();
      setOverview(data);
    } catch {
      // Keep last known counts if a background refresh fails
    } finally {
      setIsLoadingOverview(false);
    }
  }, [user]);

  useEffect(() => {
    if (isLoading) return;
    if (!user || user.role !== UserRole.ADMIN) {
      setIsLoadingOverview(false);
      return;
    }
    void refreshOverview();
  }, [isLoading, user, refreshOverview]);

  const value = useMemo<AdminOverviewContextValue>(
    () => ({ overview, isLoadingOverview, refreshOverview }),
    [overview, isLoadingOverview, refreshOverview],
  );

  return (
    <AdminOverviewContext.Provider value={value}>
      {children}
    </AdminOverviewContext.Provider>
  );
}

export function useAdminOverview(): AdminOverviewContextValue {
  const ctx = useContext(AdminOverviewContext);
  if (!ctx) {
    throw new Error(
      "useAdminOverview must be used inside AdminOverviewProvider",
    );
  }
  return ctx;
}

