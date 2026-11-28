import type { Metadata } from "next";
import { SubscriptionsView } from "@/components/library/LibraryViews";

export const metadata: Metadata = { title: "Subscriptions" };

export default function Page() {
  return <SubscriptionsView />;
}
