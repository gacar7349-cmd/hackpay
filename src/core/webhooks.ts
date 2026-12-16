/**
 * Webhook signing uses HMAC-SHA256 when the runtime exposes Web Crypto. The
 * deterministic fallback keeps offline tests usable in minimal runtimes; the
 * creator's online adapter should always use its authoritative HMAC service.
 */
export async function signWebhook(
  payload: string,
  secret: string,
): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const key = await globalThis.crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = await globalThis.crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(payload),
    );
    return `sha256=${toHex(new Uint8Array(signature))}`;
  }

  let hash = 2166136261;
  for (const character of `${secret}.${payload}`) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `hp1-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export async function verifyWebhook(
  payload: string,
  secret: string,
  signature: string | undefined,
): Promise<boolean> {
  return Boolean(
    signature && signature === (await signWebhook(payload, secret)),
  );
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
