import type { Metadata } from "next";
import { MaintenanceView } from "@/components/localized-status-views";

export const metadata: Metadata = {
  title: "503 — Service Unavailable",
  description:
    "MotorBay is temporarily undergoing maintenance or experiencing a brief interruption.",
};

export default function MaintenancePage() {
  return <MaintenanceView />;
}
