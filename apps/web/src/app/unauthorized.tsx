import type { Metadata } from "next";
import { UnauthorizedView } from "@/components/localized-status-views";

export const metadata: Metadata = {
  title: "401 — Sign In Required",
  description: "Please sign in to access this page on MotorBay.",
};

export default function UnauthorizedPage() {
  return <UnauthorizedView />;
}
