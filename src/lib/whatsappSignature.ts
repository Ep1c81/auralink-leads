import { createHmac, timingSafeEqual } from "crypto";

/**
 * Verifies Meta's X-Hub-Signature-256 header: "sha256=" + hex HMAC-SHA256 of
 * the raw request body, keyed with the Meta app secret. Timing-safe.
 */
export function verifyMetaSignature(
  rawBody: string,
  header: string | null,
  appSecret: string
): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  const received = Buffer.from(header.slice("sha256=".length), "hex");
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  if (received.length !== expected.length) return false;
  return timingSafeEqual(received, expected);
}

/**
 * Fail-closed gate for the inbound WhatsApp POST. Returns null when the request
 * may proceed, or a status code to reject with. Must run before any body
 * parsing or database write.
 *  - 503 when no app secret is configured (endpoint disabled, fail closed)
 *  - 401 when the signature is missing, malformed or does not match
 */
export function checkWhatsAppPostAuth(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string | undefined
): 401 | 503 | null {
  if (!appSecret) return 503;
  return verifyMetaSignature(rawBody, signatureHeader, appSecret) ? null : 401;
}
