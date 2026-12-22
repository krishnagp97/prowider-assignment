import crypto from "crypto";

export function getWebhookSecret(): string {
  return process.env.WEBHOOK_SECRET || "prowider-webhook-secret-2026";
}

export function signWebhookPayload(payload: string): string {
  return crypto
    .createHmac("sha256", getWebhookSecret())
    .update(payload)
    .digest("hex");
}

export function verifyWebhookSignature(payload: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = signWebhookPayload(payload);
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function getTestToolsSecret(): string {
  return process.env.TEST_TOOLS_SECRET || "prowider-admin-secret-2026";
}

export function verifyTestToolsAuth(request: Request): boolean {
  const headerSecret = request.headers.get("x-test-tools-secret");
  return headerSecret === getTestToolsSecret();
}
