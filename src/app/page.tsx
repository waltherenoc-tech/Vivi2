import { Suspense } from "react";
import { HomeFeed } from "@/components/home/HomeFeed";
import { VideoCardSkeleton } from "@/components/ui/Skeleton";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid max-w-[1800px] grid-cols-1 gap-6 px-6 pt-20 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => <VideoCardSkeleton key={i} />)}
        </div>
      }
    >
      <HomeFeed />
    </Suspense>
  );
}
