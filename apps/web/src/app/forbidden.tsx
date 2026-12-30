import type { Metadata } from "next";
import { ForbiddenView } from "@/components/localized-status-views";

export const metadata: Metadata = {
  title: "403 — Access Denied",
  description: "You do not have permission to view this page on MotorBay.",
};

export default function ForbiddenPage() {
  return <ForbiddenView />;
}
