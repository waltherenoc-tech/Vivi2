import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdmin } from "@/lib/supabase/admin.server";
import { getUserIdFromRequest } from "@/lib/supabase/auth.server";

/** Admins are the accounts whose email is listed in ADMIN_EMAILS (comma separated). */
function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export async function requireAdmin(req: Request): Promise<{ admin: SupabaseClient; userId: string } | null> {
  const admin = getAdmin();
  const list = adminEmails();
  if (!admin || !list.length) return null;
  const userId = await getUserIdFromRequest(req);
  if (!userId) return null;
  const { data } = await admin.auth.admin.getUserById(userId);
  const email = data.user?.email?.toLowerCase();
  return email && list.includes(email) ? { admin, userId } : null;
}

export async function isBanned(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await admin.rpc("is_banned", { p_user: userId });
  return data === true;
}
