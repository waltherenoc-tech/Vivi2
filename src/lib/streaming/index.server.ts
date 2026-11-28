import "server-only";
import { isMuxConfigured, muxProvider } from "./mux.server";
import type { ProviderName, StreamingProvider } from "./provider";

/** Returns the configured provider, or null when running in demo mode. */
export function getStreamingProvider(): StreamingProvider | null {
  if (isMuxConfigured()) return muxProvider;
  // Cloudflare Stream can be added here with the same interface.
  return null;
}

export function activeProviderName(): ProviderName {
  return getStreamingProvider()?.name ?? "none";
}
