import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin-auth.server";

export async function GET(req: Request) {
  return NextResponse.json({ admin: Boolean(await requireAdmin(req)) }, { headers: { "Cache-Control": "no-store" } });
}
