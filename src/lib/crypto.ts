import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for secrets stored in integrations.encrypted_credentials (a bytea column).
 * Generate the key once:  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 * and set it as GARMIN_ENCRYPTION_KEY. Losing it means users must reconnect; leaking it exposes stored keys.
 */
function key(): Buffer {
  const raw = process.env.GARMIN_ENCRYPTION_KEY;
  if (!raw) throw new Error("GARMIN_ENCRYPTION_KEY is not configured");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error("GARMIN_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return buf;
}

/** Returns a PostgREST bytea literal (`\x...`) holding iv | auth tag | ciphertext. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `\\x${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("hex")}`;
}

/** Accepts what PostgREST returns for a bytea column (`\x...` hex). */
export function decryptSecret(stored: string): string {
  const hex = stored.startsWith("\\x") ? stored.slice(2) : stored;
  const buf = Buffer.from(hex, "hex");
  if (buf.length < 29) throw new Error("Stored credential is malformed");
  const decipher = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
}
