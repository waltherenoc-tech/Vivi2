import { tr } from "@/lib/i18n";
import type { Metadata } from "next";
import { ChannelView } from "@/components/channel/ChannelView";
import { RemoteChannel } from "@/components/remote/RemoteChannel";
import { catalog } from "@/lib/services/catalog";
import { channelMeta } from "@/lib/server/meta.server";

export async function generateMetadata({ params }: PageProps<"/channel/[handle]">): Promise<Metadata> {
  const { handle } = await params;
  const c = catalog.getCreator(decodeURIComponent(handle));
  if (c) return { title: c.name, description: c.description };
  return (await channelMeta(decodeURIComponent(handle).replace(/^@/, ""))) ?? { title: tr("Channel") };
}

export default async function ChannelPage({ params }: PageProps<"/channel/[handle]">) {
  const { handle } = await params;
  const h = decodeURIComponent(handle).replace(/^@/, "");
  const demo = catalog.getCreator(h);
  return demo ? <ChannelView creator={demo} /> : <RemoteChannel handle={h} />;
}
