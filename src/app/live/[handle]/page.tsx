import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { LiveView } from "@/components/live/LiveView";
import { channelMeta } from "@/lib/server/meta.server";

export async function generateMetadata({ params }: PageProps<"/live/[handle]">): Promise<Metadata> {
  const { handle } = await params;
  const h = decodeURIComponent(handle).replace(/^@/, "");
  return (await channelMeta(h, true)) ?? { title: `${tr("Live")} · @${h}` };
}

export default async function LivePage({ params }: PageProps<"/live/[handle]">) {
  const { handle } = await params;
  return <LiveView handle={decodeURIComponent(handle).replace(/^@/, "").toLowerCase()} />;
}
