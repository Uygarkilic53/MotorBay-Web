import type { Metadata } from "next";
import { NotFoundView } from "@/components/localized-status-views";

export const metadata: Metadata = {
  title: "404 — Page Not Found",
  description: "The page you requested could not be found on MotorBay.",
};

export default function NotFoundPage() {
  return <NotFoundView />;
}
