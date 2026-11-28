import type { Metadata } from "next";
import { tr } from "@/lib/i18n";
import { LiveView } from "@/components/live/LiveView";

export async function generateMetadata({ params }: PageProps<"/live/[handle]">): Promise<Metadata> {
  const { handle } = await params;
  return { title: `${tr("Live")} · @${decodeURIComponent(handle).replace(/^@/, "")}` };
}

export default async function LivePage({ params }: PageProps<"/live/[handle]">) {
  const { handle } = await params;
  return <LiveView handle={decodeURIComponent(handle).replace(/^@/, "").toLowerCase()} />;
}
