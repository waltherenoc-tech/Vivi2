import type { Metadata } from "next";
import { Suspense } from "react";
import { PremiumView } from "@/components/premium/PremiumView";

export const metadata: Metadata = {
  title: "Vivi2 Premium",
  description: "Download videos to watch offline, upload without limits and get the Premium badge. $5.99 a month or $59.99 a year, cancel anytime.",
};

export default function Page() {
  return (
    <Suspense>
      <PremiumView />
    </Suspense>
  );
}
