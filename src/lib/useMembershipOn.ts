"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "./supabase/client";
import { useSession } from "./store/session";

/** Whether the signed-in creator currently offers memberships (so uploads can be members-only). */
export function useMembershipOn(): boolean {
  const { user, mode } = useSession();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || mode !== "supabase" || !user) return;
    (async () => {
      const { data: ch } = await sb.from("channels").select("id").eq("owner_id", user.id).maybeSingle();
      if (!ch) return;
      const { data } = await sb.from("creator_accounts").select("membership_enabled, charges_enabled").eq("channel_id", ch.id).maybeSingle();
      setOn(Boolean(data?.membership_enabled && data?.charges_enabled));
    })();
  }, [user, mode]);
  return on;
}
