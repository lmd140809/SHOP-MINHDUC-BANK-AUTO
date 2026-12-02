import crypto from "node:crypto";

const BASE = process.env.APIPAY_BASE_URL || "https://app.apipay.vn";

function authHeader() {
  const access = process.env.APIPAY_ACCESS_KEY;
  const secret = process.env.APIPAY_SECRET_KEY;
  if (!access || !secret) throw new Error("Missing ApiPay access/secret key");
  const auth = Buffer.from(`${access}:${secret}`).toString("base64");
  return `Bearer ${auth}`;
}

export async function apiPayRequest(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      Authorization: authHeader(),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(20000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`ApiPay HTTP ${response.status}: ${JSON.stringify(body)}`);
  }
  return body;
}

export async function createPaymentRequest({ amount, content }) {
  const bankPublicId = process.env.APIPAY_BANK_PUBLIC_ID;
  if (!bankPublicId) throw new Error("APIPAY_BANK_PUBLIC_ID is not configured");
  const result = await apiPayRequest("/v1/client/payment-requests", {
    method: "POST",
    body: JSON.stringify({
      bankPublicId,
      amount: String(amount),
      content
    })
  });
  if (!result?.data?.publicId || !result?.data?.payUrl) {
    throw new Error("ApiPay response missing data.publicId or data.payUrl");
  }
  return result.data;
}

export function verifyWebhookSignature(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || !signature || !secret) return false;
  const receivedHex = String(signature).trim();
  if (!/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(receivedHex, "hex");
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}
