/**
 * Server-side streaming provider interface. Implementations hold API secrets and
 * must only be imported from route handlers / server code.
 */
export type ProviderName = "mux" | "cloudflare" | "none";

export interface DirectUpload {
  uploadId: string;
  /** URL the browser PUTs the file to (provider-hosted, so large files never touch our servers). */
  uploadUrl: string;
}

export type UploadState =
  | { stage: "waiting" }          // upload URL created, file not received yet
  | { stage: "processing"; assetId: string }
  | { stage: "ready"; assetId: string; playbackId: string; durationSec?: number }
  | { stage: "errored"; message: string };

export interface StreamingProvider {
  name: Exclude<ProviderName, "none">;
  /** passthrough is echoed back in webhooks so the asset can be matched to our video row. */
  createDirectUpload(opts: { corsOrigin: string; passthrough: string; captions?: "en" | "es" | null }): Promise<DirectUpload>;
  getUploadState(uploadId: string): Promise<UploadState>;
  deleteAsset(assetId: string): Promise<void>;
}
