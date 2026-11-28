"use client";

import { useSyncExternalStore } from "react";
import { getVersion, subscribe } from "./registry";

/** Re-renders the caller when real content is added to the registry. */
export function useCatalogVersion() {
  return useSyncExternalStore(subscribe, getVersion, () => 0);
}
