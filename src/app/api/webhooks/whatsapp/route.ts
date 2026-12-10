import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabase } from "@/lib/supabase";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    return new Response(p.get("hub.challenge") ?? "");
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!secret || !phoneId || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return new Response("Unavailable", { status: 503 });
  }
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return new Response("Forbidden", { status: 403 });
  const raw = Buffer.from(await request.arrayBuffer());
  const expected = createHmac("sha256", secret).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"))) {
    return new Response("Forbidden", { status: 403 });
  }
  let payload;
  try { payload = JSON.parse(raw.toString("utf8")); } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  if (payload?.object !== "whatsapp_business_account") return NextResponse.json({ status: "ignored" });
  try {
    for (const entry of Array.isArray(payload.entry) ? payload.entry : []) {
      for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
        if (change?.field !== "messages" || change.value?.metadata?.phone_number_id !== phoneId) continue;
        for (const msg of Array.isArray(change.value.messages) ? change.value.messages : []) {
          if (msg?.type !== "text" || typeof msg.text?.body !== "string" || !msg.text.body.trim() ||
              typeof msg.from !== "string" || !/^[1-9][0-9]{6,14}$/.test(msg.from) ||
              typeof msg.id !== "string" || !msg.id || msg.id.length > 512) continue;
          const { error } = await getSupabase().rpc("store_authorized_whatsapp_inbound", {
            p_phone: msg.from, p_message_id: msg.id, p_body: msg.text.body, p_timestamp: typeof msg.timestamp === "string" ? msg.timestamp : null
          });
          if (error) return new Response("Unavailable", { status: 503 });
        }
      }
    }
  } catch {
    return new Response("Unavailable", { status: 503 });
  }
  return NextResponse.json({ status: "ok" });
}
