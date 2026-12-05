import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === token) {
    return new Response(params.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

// Temporary quarantine: no CRM writes, AI, Make, email or replies.
// Do not resume processing until authenticated ingress, consent, exclusions
// and atomic message deduplication are implemented and tested.
export async function POST() {
  return NextResponse.json({ status: "ignored" });
}
