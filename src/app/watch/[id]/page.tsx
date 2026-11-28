import { tr } from "@/lib/i18n";
import type { Metadata } from "next";
import { WatchView } from "@/components/watch/WatchView";
import { RemoteWatch } from "@/components/remote/RemoteWatch";
import { catalog } from "@/lib/services/catalog";
import { videoMeta } from "@/lib/server/meta.server";

export async function generateMetadata({ params }: PageProps<"/watch/[id]">): Promise<Metadata> {
  const { id } = await params;
  const v = catalog.getVideo(id);
  if (!v) return (await videoMeta(id)) ?? { title: tr("Watch") };
  return {
    title: v.title,
    description: v.description.split("\n")[0],
    openGraph: { title: v.title, images: [v.thumbnailUrl], type: "video.other" },
  };
}

export default async function WatchPage({ params }: PageProps<"/watch/[id]">) {
  const { id } = await params;
  const known = catalog.getVideo(id);
  return known ? <WatchView key={known.id} video={known} /> : <RemoteWatch id={id} />;
}
