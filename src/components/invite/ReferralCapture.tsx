"use client";

import { useEffect } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useSession } from "@/lib/store/session";

const KEY = "vivi2.ref";

/** Remembers ?ref=handle from an invite link and credits the inviter once the visitor signs up. */
export function ReferralCapture() {
  const { user, mode } = useSession();

  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      if (ref && /^[a-z0-9_.]{3,30}$/i.test(ref)) localStorage.setItem(KEY, ref.toLowerCase());
    } catch {}
  }, []);

  useEffect(() => {
    if (mode !== "supabase" || !user) return;
    let ref: string | null = null;
    try { ref = localStorage.getItem(KEY); } catch {}
    if (!ref) return;
    const sb = getSupabase();
    if (!sb) return;
    // The server only accepts it for accounts created in the last 7 days, and only once.
    sb.rpc("claim_referral", { p_handle: ref }).then(() => {
      try { localStorage.removeItem(KEY); } catch {}
    });
  }, [user, mode]);

  return null;
}
