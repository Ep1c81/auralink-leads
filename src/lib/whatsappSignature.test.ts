import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "crypto";
import { checkWhatsAppPostAuth, verifyMetaSignature } from "./whatsappSignature.ts";

const SECRET = "test-app-secret-not-real";
const BODY = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
const sign = (body: string, secret = SECRET) =>
  "sha256=" + createHmac("sha256", secret).update(body, "utf8").digest("hex");

test("valid signature over the raw body is accepted", () => {
  assert.equal(checkWhatsAppPostAuth(BODY, sign(BODY), SECRET), null);
});

test("missing signature header is rejected with 401", () => {
  assert.equal(checkWhatsAppPostAuth(BODY, null, SECRET), 401);
});

test("signature made with the wrong secret is rejected with 401", () => {
  assert.equal(checkWhatsAppPostAuth(BODY, sign(BODY, "other"), SECRET), 401);
});

test("tampered body fails verification", () => {
  const tampered = BODY.replace("[]", '[{"id":"x"}]');
  assert.equal(checkWhatsAppPostAuth(tampered, sign(BODY), SECRET), 401);
});

test("malformed header values are rejected without throwing", () => {
  assert.equal(checkWhatsAppPostAuth(BODY, "sha256=", SECRET), 401);
  assert.equal(checkWhatsAppPostAuth(BODY, "sha256=zz", SECRET), 401);
  assert.equal(checkWhatsAppPostAuth(BODY, "md5=" + "a".repeat(64), SECRET), 401);
  assert.equal(checkWhatsAppPostAuth(BODY, "sha256=" + "a".repeat(10), SECRET), 401);
});

test("no app secret configured fails closed with 503 even for a valid-looking signature", () => {
  assert.equal(checkWhatsAppPostAuth(BODY, sign(BODY), undefined), 503);
  assert.equal(checkWhatsAppPostAuth(BODY, null, undefined), 503);
});

test("verifyMetaSignature returns false for empty header", () => {
  assert.equal(verifyMetaSignature(BODY, "", SECRET), false);
});
