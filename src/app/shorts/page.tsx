import type { Metadata } from "next";
import { Suspense } from "react";
import { ShortsFeed } from "@/components/shorts/ShortsFeed";

export const metadata: Metadata = { title: "Shorts" };

export default function ShortsPage() {
  return (
    <Suspense fallback={<div className="h-[calc(100dvh-var(--header-h))] bg-black" />}>
      <ShortsFeed />
    </Suspense>
  );
}
