import { tr } from "@/lib/i18n";
import Link from "next/link";
import type { Creator } from "@/lib/types";
import { formatCount } from "@/lib/format";
import { Avatar } from "../ui/Avatar";
import { VerifiedBadge } from "../ui/VerifiedBadge";
import { SubscribeButton } from "./SubscribeButton";

export function CreatorCard({ creator }: { creator: Creator }) {
  return (
    <div className="flex w-[200px] shrink-0 snap-start flex-col items-center rounded-[var(--radius-card)] border border-steel/70 bg-charcoal px-4 pb-4 pt-6 text-center sm:w-[212px]">
      <Link href={`/channel/${creator.handle}`} className="flex flex-col items-center rounded-lg">
        <Avatar name={creator.name} src={creator.avatarUrl || undefined} size={76} />
        <span className="mt-3 flex items-center gap-1 font-semibold">
          <span className="line-clamp-1">{creator.name}</span>
          {creator.verified && <VerifiedBadge />}
        </span>
        <span className="mt-0.5 text-xs text-fog">{formatCount(creator.subscribers)} {tr("subscribers")}</span>
        <span className="mt-1 text-xs text-mist">{creator.primaryCategory}</span>
      </Link>
      <div className="mt-4">
        <SubscribeButton creatorId={creator.id} creatorName={creator.name} size="sm" />
      </div>
    </div>
  );
}
