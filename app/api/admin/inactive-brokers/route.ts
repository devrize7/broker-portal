import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/route-auth";
import { getRoster } from "@/lib/roster";
import { listInactiveBrokers } from "@/lib/inactive-brokers";

export const dynamic = "force-dynamic";

/** Admin-only list of brokers marked inactive. Active brokers are not included. */
export async function GET() {
  const { isAdmin, response } = await requireAdmin();
  if (!isAdmin) return response;

  const roster = await getRoster();
  return NextResponse.json({ brokers: listInactiveBrokers(roster) });
}
