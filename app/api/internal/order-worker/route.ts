import { NextRequest, NextResponse } from "next/server";
import { safeSecretEquals } from "@/lib/order-worker-runtime";
import { runOrderWorkerTick } from "@/lib/order-worker-entry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Authenticated queue consumer. It is inert unless every operational gate is explicitly enabled. */
export async function GET(request: NextRequest) {
  const secret = process.env.ORDER_WORKER_CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret || !safeSecretEquals(authorization, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (process.env.ORDER_WORKER_ENABLED !== "true" || process.env.ORDER_PIPELINE_VALIDATED !== "true") {
    return NextResponse.json({ error: "Order worker disabled" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const result = await runOrderWorkerTick();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Do not return addresses, supplier responses, Stripe identifiers or secret-bearing errors.
    return NextResponse.json({ error: "Order worker failed" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
