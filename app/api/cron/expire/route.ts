import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { expireOverdue } from "@/lib/matching";
import { db } from "@/lib/db";

// Optional scheduled job: returns overdue assignments to the rotation and cleans old sessions.
// Call with header "Authorization: Bearer <CRON_SECRET>". Pages also do this on their own when people use them.
export async function GET(req: NextRequest) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) return new NextResponse("Not allowed", { status: 401 });
  const expired = await expireOverdue();
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const tokens = await db.token.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 864e5) } } });
  return NextResponse.json({ expired, sessions: sessions.count, tokens: tokens.count });
}
