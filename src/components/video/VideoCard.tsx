import Link from "next/link";
import type { Video } from "@/lib/types";
import { catalog } from "@/lib/services/catalog";
import { formatViews, timeAgo } from "@/lib/format";
import { Avatar } from "../ui/Avatar";
import { VerifiedBadge } from "../ui/VerifiedBadge";
import { Thumbnail } from "./Thumbnail";
import { VideoMenu } from "./VideoMenu";

export function VideoMeta({ video }: { video: Video }) {
  return (
    <span className="flex flex-wrap gap-x-2 text-[13px] text-fog">
      <span>{formatViews(video.views)}</span>
      <span aria-hidden className="text-mist">/</span>
      <time dateTime={video.publishedAt} suppressHydrationWarning>{timeAgo(video.publishedAt)}</time>
    </span>
  );
}

export function VideoCard({ video, priority }: { video: Video; priority?: boolean }) {
  const creator = catalog.getCreator(video.creatorId)!;
  return (
    <article className="group relative">
      <Link href={`/watch/${video.id}`} className="block rounded-[var(--radius-thumb)]" aria-label={video.title}>
        <Thumbnail video={video} priority={priority} sizes="(min-width:1536px) 22vw, (min-width:1024px) 30vw, (min-width:640px) 46vw, 100vw" />
      </Link>
      <div className="mt-3 flex gap-3">
        <Link href={`/channel/${creator.handle}`} aria-label={creator.name} className="h-fit rounded-full">
          <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={36} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/watch/${video.id}`} className="rounded">
            <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-paper">{video.title}</h3>
          </Link>
          <Link href={`/channel/${creator.handle}`} className="mt-1 flex w-fit items-center gap-1 rounded text-[13px] text-fog hover:text-paper">
            {creator.name}
            {creator.verified && <VerifiedBadge />}
          </Link>
          <VideoMeta video={video} />
        </div>
        <VideoMenu video={video} />
      </div>
    </article>
  );
}

/** Horizontal layout for search results, history and lists. */
export function VideoRow({ video, actions, showDescription = false }: { video: Video; actions?: React.ReactNode; showDescription?: boolean }) {
  const creator = catalog.getCreator(video.creatorId)!;
  return (
    <article className="group flex gap-3 sm:gap-4">
      <Link href={`/watch/${video.id}`} aria-label={video.title} className="w-[44%] max-w-[360px] shrink-0 rounded-[var(--radius-thumb)] sm:w-[40%]">
        <Thumbnail video={video} sizes="(min-width:640px) 360px, 45vw" />
      </Link>
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-start gap-2">
          <Link href={`/watch/${video.id}`} className="min-w-0 flex-1 rounded">
            <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug sm:text-base">{video.title}</h3>
          </Link>
          {actions ?? <VideoMenu video={video} />}
        </div>
        <VideoMeta video={video} />
        <Link href={`/channel/${creator.handle}`} className="mt-2 flex w-fit items-center gap-2 rounded text-[13px] text-fog hover:text-paper">
          <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={22} />
          {creator.name}
          {creator.verified && <VerifiedBadge />}
        </Link>
        {showDescription && <p className="mt-2 hidden line-clamp-2 text-[13px] text-mist sm:block">{video.description.split("\n")[0]}</p>}
      </div>
    </article>
  );
}

export function VideoGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{children}</div>;
}
