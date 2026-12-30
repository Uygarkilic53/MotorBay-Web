import type { Metadata } from "next";
import { headers } from "next/headers";
import type { PublicDealerDto } from "@repo/shared";
import { DealershipsDirectory } from "@/components/dealerships-directory";
import { serverFetch } from "@/lib/api";

export const metadata: Metadata = {
  title: "Dealerships",
  description:
    "Browse verified automotive dealerships across Turkey and inspect their active inventory on MotorBay.",
};

export const dynamic = "force-dynamic";

export default async function DealershipsPage() {
  let dealers: PublicDealerDto[] = [];
  let loadError = false;

  try {
    const reqHeaders = await headers();
    const forwardedFor =
      reqHeaders.get("x-forwarded-for") ??
      reqHeaders.get("x-real-ip") ??
      undefined;
    const res = await serverFetch<{ dealers: PublicDealerDto[] }>(
      "/api/dealers",
      { forwardedFor },
    );
    dealers = res.dealers;
  } catch {
    loadError = true;
  }

  return <DealershipsDirectory dealers={dealers} loadError={loadError} />;
}
