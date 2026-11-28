"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "./supabase/client";
import { isReal } from "./data/registry";
import { useSession } from "./store/session";

export interface CreatorOffer {
  tipsEnabled: boolean;
  membershipEnabled: boolean;
  priceCents: number;
  perks: string;
  isMember: boolean;
  loaded: boolean;
}
const NONE: CreatorOffer = { tipsEnabled: false, membershipEnabled: false, priceCents: 0, perks: "", isMember: false, loaded: false };

/** What a channel offers (membership, tips) and whether the viewer is already a member. */
export function useCreatorOffer(channelId: string): CreatorOffer & { reload: () => void } {
  const { user, ready } = useSession();
  const [offer, setOffer] = useState<CreatorOffer>(NONE);
  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !isReal(channelId)) return setOffer({ ...NONE, loaded: true });
    const [{ data }, member] = await Promise.all([
      sb.from("creator_accounts").select("charges_enabled, membership_enabled, membership_price_cents, membership_perks").eq("channel_id", channelId).maybeSingle(),
      user ? sb.rpc("is_member", { p_channel: channelId }) : Promise.resolve({ data: false }),
    ]);
    const d = data as { charges_enabled: boolean; membership_enabled: boolean; membership_price_cents: number; membership_perks: string } | null;
    setOffer({
      tipsEnabled: Boolean(d?.charges_enabled),
      membershipEnabled: Boolean(d?.charges_enabled && d?.membership_enabled),
      priceCents: d?.membership_price_cents ?? 0,
      perks: d?.membership_perks ?? "",
      isMember: member.data === true,
      loaded: true,
    });
  }, [channelId, user]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data load
    if (ready) load();
  }, [ready, load]);
  return { ...offer, reload: load };
}

export const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
