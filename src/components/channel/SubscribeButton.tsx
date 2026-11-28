"use client";

import { tr } from "@/lib/i18n";

import { BellRing } from "lucide-react";
import { useLibrary } from "@/lib/store/library";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";

export function SubscribeButton({ creatorId, creatorName, size = "md" }: { creatorId: string; creatorName: string; size?: "sm" | "md" }) {
  const { subscriptions, toggleSubscription, hydrated } = useLibrary();
  const toast = useToast();
  const on = hydrated && subscriptions.includes(creatorId);
  return (
    <Button
      size={size}
      variant={on ? "subscribed" : "primary"}
      aria-pressed={on}
      onClick={() => {
        toggleSubscription(creatorId);
        toast(on ? tr("Unsubscribed from {name}", { name: creatorName }) : tr("Subscribed to {name}", { name: creatorName }), {
          action: { label: tr("Undo"), onClick: () => toggleSubscription(creatorId) },
        });
      }}
    >
      {on && <BellRing className="h-4 w-4" />}
      {on ? tr("Subscribed") : tr("Subscribe")}
    </Button>
  );
}
