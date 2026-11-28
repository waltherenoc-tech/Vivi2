"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SearchX } from "lucide-react";
import type { Creator } from "@/lib/types";
import { loadChannel } from "@/lib/services/remote";
import { ChannelView } from "../channel/ChannelView";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";

export function RemoteChannel({ handle }: { handle: string }) {
  const [state, setState] = useState<"loading" | "missing" | Creator>("loading");
  useEffect(() => {
    let alive = true;
    loadChannel(handle).then((c) => alive && setState(c ?? "missing")).catch(() => alive && setState("missing"));
    return () => { alive = false; };
  }, [handle]);
  if (state === "loading")
    return <div className="mx-auto max-w-[1500px] px-4 pt-3 sm:px-6"><Skeleton className="aspect-[6/1] w-full rounded-2xl" /><Skeleton className="mt-5 h-24 w-80" /></div>;
  if (state === "missing")
    return <EmptyState icon={SearchX} title={tr("Channel not found")} body={tr("Check the handle, or look the creator up in search.")} action={<Link href="/" className="inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Back to Home")}</Link>} />;
  return <ChannelView creator={state} />;
}
