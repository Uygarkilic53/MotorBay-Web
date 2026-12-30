import type { Metadata } from "next";
import { ListingNotFoundView } from "@/components/localized-status-views";

export const metadata: Metadata = {
  title: "404 — Vehicle Not Found",
  description: "This vehicle listing is no longer available on MotorBay.",
};

export default function ListingNotFoundPage() {
  return <ListingNotFoundView />;
}
