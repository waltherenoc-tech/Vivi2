import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface CreatorAccount {
  channel_id: string;
  stripe_account_id: string | null;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  membership_enabled: boolean;
  membership_price_cents: number;
  membership_perks: string;
}

export async function channelOfUser(admin: SupabaseClient, userId: string) {
  const { data } = await admin.from("channels").select("id, handle, name").eq("owner_id", userId).maybeSingle();
  return data as { id: string; handle: string; name: string } | null;
}

export async function creatorAccount(admin: SupabaseClient, channelId: string): Promise<CreatorAccount | null> {
  const { data } = await admin.from("creator_accounts").select("*").eq("channel_id", channelId).maybeSingle();
  return (data as CreatorAccount) ?? null;
}
