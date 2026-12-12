import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabase, resolveSupabaseEnv } from "@/lib/supabase";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token)
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  return new Response("Forbidden", { status: 403 });
}

type Message = { from?: string; id?: string; timestamp?: string; type?: string; text?: { body?: string } };
type Payload = { object?: string; entry?: { changes?: { field?: string; value?: { messages?: Message[] } }[] }[] };

export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return new Response("Unavailable", { status: 503 });
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  if (!/^sha256=[a-f0-9]{64}$/i.test(signature)) return new Response("Forbidden", { status: 403 });
  const raw = Buffer.from(await request.arrayBuffer());
  const expected = createHmac("sha256", secret).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex")))
    return new Response("Forbidden", { status: 403 });
  let payload: Payload;
  try { payload = JSON.parse(raw.toString("utf8")); }
  catch { return new Response("Invalid JSON", { status: 400 }); }
  if (payload?.object !== "whatsapp_business_account") return NextResponse.json({ status: "ignored" });
  try {
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "messages") continue;
        for (const m of change.value?.messages ?? []) {
          if (m.type !== "text" || typeof m.from !== "string" || !/^[1-9][0-9]{6,14}$/.test(m.from) ||
              typeof m.id !== "string" || !m.id || m.id.length > 512 ||
              typeof m.text?.body !== "string" || !m.text.body.trim() || m.text.body.length > 65536) continue;
          if (resolveSupabaseEnv().keyName !== "SUPABASE_SERVICE_ROLE_KEY")
            return new Response("Unavailable", { status: 503 });
          const { error } = await getSupabase().rpc("store_authorized_whatsapp_inbound", {
            p_phone: m.from, p_message_id: m.id, p_body: m.text.body,
            p_timestamp: typeof m.timestamp === "string" ? m.timestamp : null,
          });
          if (error) return new Response("Unavailable", { status: 503 });
        }
      }
    }
  } catch { return new Response("Unavailable", { status: 503 }); }
  // No Make, AI, email or outbound WhatsApp calls. Atomic database policy and receipt gate.
  return NextResponse.json({ status: "acknowledged" });
}
