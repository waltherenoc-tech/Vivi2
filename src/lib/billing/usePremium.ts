"use client";

import { useEffect, useSyncExternalStore } from "react";
import { authedFetch } from "../services/remote";
import { useSession } from "../store/session";

export interface PremiumStatus {
  /** Stripe is set up on the server, so Premium rules apply. */
  enabled: boolean;
  premium: boolean;
  status: string;
  /** "month" | "year" */
  plan: string | null;
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  hasCustomer: boolean;
  loaded: boolean;
}

const EMPTY: PremiumStatus = { enabled: false, premium: false, status: "none", plan: null, renewsAt: null, cancelAtPeriodEnd: false, hasCustomer: false, loaded: false };
let state = EMPTY;
let forUser: string | null | undefined;
const listeners = new Set<() => void>();
const set = (s: PremiumStatus) => {
  state = s;
  listeners.forEach((l) => l());
};

export async function refreshPremium() {
  try {
    const r = await authedFetch("/api/billing/status", { cache: "no-store" });
    set({ ...EMPTY, ...(await r.json()), loaded: true });
  } catch {
    set({ ...state, loaded: true });
  }
}

/** Vivi2 Premium status for the signed-in user (re-checked when the user changes). */
export function usePremium(): PremiumStatus {
  const { user, ready } = useSession();
  const uid = ready ? (user?.id ?? null) : undefined;
  useEffect(() => {
    if (uid === undefined || uid === forUser) return;
    forUser = uid;
    refreshPremium();
  }, [uid]);
  return useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => state,
    () => EMPTY,
  );
}
