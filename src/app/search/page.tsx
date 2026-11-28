import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchResults } from "@/components/search/SearchResults";
import { Skeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1100px] space-y-5 px-6 pt-6">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-40 w-full" />)}</div>}>
      <SearchResults />
    </Suspense>
  );
}
