"use client";

import { useEffect, useState } from "react";
import { authedFetch } from "./services/remote";
import { useSession } from "./store/session";

/** True when the signed-in account is listed in ADMIN_EMAILS on the server. */
export function useIsAdmin(): boolean | null {
  const { user, ready, mode } = useSession();
  const [state, setState] = useState<{ uid: string | null; admin: boolean } | null>(null);
  const uid = ready && mode === "supabase" ? (user?.id ?? null) : null;
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    authedFetch("/api/admin/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { admin?: boolean }) => alive && setState({ uid, admin: Boolean(j.admin) }))
      .catch(() => alive && setState({ uid, admin: false }));
    return () => {
      alive = false;
    };
  }, [uid]);
  if (!ready) return null;
  if (!uid) return false;
  return state?.uid === uid ? state.admin : null;
}
