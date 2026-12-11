import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { CJ_API_BASE_URL, getCjAccessToken } from "@/lib/cj";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function response(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function authorized(req: NextRequest) {
  const expected = process.env.CJ_WEBHOOK_SETUP_TOKEN || "";
  const supplied = req.headers.get("x-setup-token") || "";
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return expectedBytes.length > 0
    && expectedBytes.length === suppliedBytes.length
    && timingSafeEqual(expectedBytes, suppliedBytes);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return response({ error: "Not found." }, 404);

  let action = "";
  try {
    const body = await req.json() as { action?: unknown };
    action = typeof body.action === "string" ? body.action : "";
  } catch {
    return response({ error: "Invalid request." }, 400);
  }

  try {
    const cj = await getCjAccessToken();
    if (action === "open-id") {
      return response({ openId: String(cj.openId) });
    }
    if (action !== "register") return response({ error: "Unsupported action." }, 400);

    const baseUrl = (process.env.SITE_URL || "https://sweltr-store-five.vercel.app").replace(/\/$/, "");
    const callbackUrl = `${baseUrl}/api/webhooks/cj`;
    const parsedCallback = new URL(callbackUrl);
    if (parsedCallback.protocol !== "https:" || parsedCallback.hostname !== "sweltr-store-five.vercel.app") {
      return response({ error: "Production callback URL rejected." }, 400);
    }
    const topic = (type: "ENABLE" | "CANCEL") => ({ type, callbackUrls: [callbackUrl] });
    const registration = await fetch(`${CJ_API_BASE_URL}/webhook/set`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CJ-Access-Token": cj.accessToken,
      },
      body: JSON.stringify({
        product: topic("CANCEL"),
        stock: topic("CANCEL"),
        order: topic("ENABLE"),
        logistics: topic("ENABLE"),
        undeliveredOrder: topic("ENABLE"),
      }),
      cache: "no-store",
    });
    const result = await registration.json() as { code?: unknown; result?: unknown; data?: unknown; message?: unknown };
    if (Number(result.code) === 1606000) {
      return response({ state: "already-configured", changed: false });
    }
    if (!registration.ok || result.result !== true || result.data === false) {
      return response({ state: "rejected", code: Number(result.code) || registration.status }, 502);
    }
    return response({ state: "configured", changed: true });
  } catch {
    return response({ error: "CJ webhook setup failed." }, 502);
  }
}
