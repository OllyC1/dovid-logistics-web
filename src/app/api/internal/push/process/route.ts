import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { processPushQueue } from "@/lib/notifications/push";

export const runtime = "nodejs";

function authorized(request: NextRequest) {
  const configured = process.env.PUSH_WORKER_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!configured || !supplied) return false;
  const left = Buffer.from(configured);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await processPushQueue(10), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("Push queue processing failed", error instanceof Error ? error.message : "Unknown push queue error");
    return NextResponse.json({ error: "Push queue processing failed" }, { status: 503 });
  }
}

