"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FIELD_LIMITS,
  UserRole,
  type AdminUserDto,
  type ListingsPaginationDto,
} from "@repo/shared";
import { Ban, CheckCircle2, Search, Users } from "lucide-react";
import { RoleBadge } from "@/components/admin/admin-badges";
import { useAdminOverview } from "@/components/admin/admin-context";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { PaginationControls } from "@/components/admin/pagination-controls";
import { LoadingSpinner } from "@/components/loading-spinner";
import { adminApi, ApiClientError } from "@/lib/api";
import { formatDate, getUserRoleLabel } from "@/lib/format";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";
import { useAuth } from "@/providers/auth-provider";

const INITIAL_PAGINATION: ListingsPaginationDto = {
  total: 0,
  page: 1,
  limit: 15,
  totalPages: 1,
};

export default function AdminUsersPage() {
  const { user: currentAdmin } = useAuth();
  const { language, dict, fmt } = useI18n();
  const { refreshOverview } = useAdminOverview();

  const [roleFilter, setRoleFilter] = useState<UserRole | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">(
    "ALL",
  );
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [pagination, setPagination] =
    useState<ListingsPaginationDto>(INITIAL_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [targetUser, setTargetUser] = useState<AdminUserDto | null>(null);
  const [roleTarget, setRoleTarget] = useState<{
    user: AdminUserDto;
    nextRole: UserRole;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.users({
        role: roleFilter === "ALL" ? undefined : roleFilter,
        isActive:
          statusFilter === "ALL"
            ? undefined
            : statusFilter === "ACTIVE",
        search: debouncedSearch || undefined,
        page,
        limit: 15,
      });
      setUsers(res.items);
      setPagination(res.pagination);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to load users.",
      );
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, debouncedSearch, page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function handleConfirmToggleStatus() {
    if (!targetUser) return;
    const nextIsActive = !targetUser.isActive;
    setBusy(true);
    try {
      const res = await adminApi.updateUserStatus(targetUser.id, {
        isActive: nextIsActive,
      });
      setUsers((prev) =>
        prev.map((item) => (item.id === res.user.id ? res.user : item)),
      );
      notify.success(
        res.user.isActive
          ? `${res.user.fullName} has been reactivated.`
          : `${res.user.fullName} suspended and active sessions revoked.`,
      );
      setTargetUser(null);
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to update user status.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRoleChange() {
    if (!roleTarget) return;
    setBusy(true);
    try {
      const res = await adminApi.updateUserRole(roleTarget.user.id, {
        role: roleTarget.nextRole,
      });
      setUsers((prev) =>
        prev.map((item) => (item.id === res.user.id ? res.user : item)),
      );
      notify.success(
        fmt(dict.admin.users.roleUpdateSuccess, {
          name: res.user.fullName,
          role: getUserRoleLabel(res.user.role, language),
        }),
      );
      setRoleTarget(null);
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : dict.admin.users.roleUpdateError,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          {dict.admin.consoleTitle}
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
          {dict.admin.users.title}
        </h1>
        <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
          {dict.admin.users.subtitle}
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as UserRole | "ALL");
              setPage(1);
            }}
            className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
          >
            <option value="ALL">All Roles</option>
            <option value={UserRole.INDIVIDUAL}>Individual</option>
            <option value={UserRole.DEALER}>Dealer</option>
            <option value={UserRole.ADMIN}>Admin</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(
                e.target.value as "ALL" | "ACTIVE" | "SUSPENDED",
              );
              setPage(1);
            }}
            className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
          />
          <input
            type="search"
            maxLength={FIELD_LIMITS.adminSearchQuery.max}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={dict.admin.users.searchPlaceholder}
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] py-2 pr-3 pl-9 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
          />
        </div>
      </div>

      {/* Users Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
        {loading ? (
          <LoadingSpinner
            variant="section"
            label="Loading users..."
            className="py-16"
          />
        ) : users.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="mx-auto h-8 w-8 text-[#94A3B8]" />
            <p className="mt-3 font-display text-lg font-bold text-[#0F172A] dark:text-white">
              No users match these filters
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-right">Listings</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#334155]">
                {users.map((row) => {
                  const isSelf = currentAdmin?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      className="transition hover:bg-[#F8FAFC] dark:hover:bg-[#0B1120]/50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#0F172A] dark:text-white">
                            {row.fullName}
                          </span>
                          {isSelf && (
                            <span className="rounded-full bg-[#2563EB]/10 px-2 py-0.5 text-[10px] font-bold text-[#2563EB] dark:text-[#93C5FD]">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {row.email}
                          {row.dealerProfile
                            ? ` · ${row.dealerProfile.companyName}`
                            : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <RoleBadge role={row.role} />
                          <select
                            aria-label={fmt(dict.admin.users.changeRoleLabel, {
                              name: row.fullName,
                            })}
                            value={row.role}
                            disabled={isSelf || busy}
                            title={
                              isSelf
                                ? dict.admin.users.selfRoleDisabled
                                : undefined
                            }
                            onChange={(e) => {
                              const nextRole = e.target.value as UserRole;
                              if (nextRole !== row.role) {
                                setRoleTarget({ user: row, nextRole });
                              }
                            }}
                            className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-1 text-[11px] font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
                          >
                            <option value={UserRole.INDIVIDUAL}>
                              {getUserRoleLabel(UserRole.INDIVIDUAL, language)}
                            </option>
                            <option
                              value={UserRole.DEALER}
                              disabled={!row.dealerProfile}
                            >
                              {row.dealerProfile
                                ? getUserRoleLabel(UserRole.DEALER, language)
                                : dict.admin.users.dealerRequiresProfile}
                            </option>
                            <option value={UserRole.ADMIN}>
                              {getUserRoleLabel(UserRole.ADMIN, language)}
                            </option>
                          </select>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-[#475569] dark:text-[#CBD5E1]">
                        {row.phone ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-[#0F172A] dark:text-white">
                        {row.listingsCount}
                      </td>
                      <td className="px-4 py-3.5">
                        {row.isActive ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]">
                            <CheckCircle2 className="h-3 w-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/50 dark:text-rose-400">
                            <Ban className="h-3 w-3" />
                            Suspended
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                        {formatDate(row.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isSelf}
                          title={
                            isSelf
                              ? "You cannot suspend your own administrator account"
                              : undefined
                          }
                          onClick={() => setTargetUser(row)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                            row.isActive
                              ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-400"
                              : "bg-[#10B981] text-white hover:bg-[#059669]"
                          }`}
                        >
                          {row.isActive ? (
                            <>
                              <Ban className="h-3.5 w-3.5" />
                              Suspend
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Reactivate
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls
          pagination={pagination}
          disabled={loading}
          onPageChange={setPage}
        />
      </div>

      <ConfirmModal
        open={targetUser !== null}
        title={
          targetUser?.isActive
            ? "Suspend user account?"
            : "Reactivate user account?"
        }
        description={
          targetUser
            ? targetUser.isActive
              ? `Suspend "${targetUser.fullName}" (${targetUser.email}). All active Redis refresh tokens for this user will be immediately revoked.`
              : `Restore login access for "${targetUser.fullName}" (${targetUser.email}).`
            : ""
        }
        confirmLabel={
          targetUser?.isActive ? "Confirm Suspend" : "Confirm Reactivate"
        }
        tone={targetUser?.isActive ? "danger" : "emerald"}
        busy={busy}
        onConfirm={() => void handleConfirmToggleStatus()}
        onCancel={() => setTargetUser(null)}
      />

      <ConfirmModal
        open={roleTarget !== null}
        title={dict.admin.users.roleModalTitle}
        description={
          roleTarget
            ? `${fmt(dict.admin.users.roleModalDescription, {
                name: roleTarget.user.fullName,
                email: roleTarget.user.email,
                fromRole: getUserRoleLabel(roleTarget.user.role, language),
                toRole: getUserRoleLabel(roleTarget.nextRole, language),
              })}${
                roleTarget.nextRole === UserRole.ADMIN
                  ? dict.admin.users.roleModalGrantAdminWarning
                  : roleTarget.user.role === UserRole.ADMIN
                    ? dict.admin.users.roleModalRevokeAdminWarning
                    : ""
              }`
            : ""
        }
        confirmLabel={dict.admin.users.roleModalConfirm}
        tone={
          roleTarget?.user.role === UserRole.ADMIN &&
          roleTarget.nextRole !== UserRole.ADMIN
            ? "danger"
            : "primary"
        }
        busy={busy}
        onConfirm={() => void handleConfirmRoleChange()}
        onCancel={() => setRoleTarget(null)}
      />
    </div>
  );
}

