import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;
/** Names the key in every sealed text, so a new one can open what the old one closed. */
const VERSION = "1";

/** Only our own machines have no key set, and nothing real is on them. */
const LOCAL_KEY = Buffer.alloc(KEY_BYTES, "zoonk-schools-local").toString("base64");

function getKey(): Buffer {
  const stored = process.env.SCHOOLS_RECORDS_KEY;

  if (!stored && process.env.VERCEL) {
    throw new Error("SCHOOLS_RECORDS_KEY is missing, so a school's records can't be sealed.");
  }

  const key = Buffer.from(stored || LOCAL_KEY, "base64");

  if (key.length !== KEY_BYTES) {
    throw new Error("SCHOOLS_RECORDS_KEY must be 32 bytes in base64.");
  }

  return key;
}

/** For what few people may read: a copy of the database alone doesn't open it. */
export function seal(words: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const body = Buffer.concat([cipher.update(words, "utf8"), cipher.final()]);

  return [
    VERSION,
    ...[iv, cipher.getAuthTag(), body].map((part) => part.toString("base64url")),
  ].join(".");
}

export function unseal(sealed: string): string {
  const [version, iv, tag, body] = sealed.split(".");

  if (version !== VERSION || !iv || !tag || body === undefined) {
    throw new Error("This isn't something we sealed.");
  }

  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));

  return Buffer.concat([
    decipher.update(Buffer.from(body, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/**
 * The same text always gives the same digest here, and nowhere without our key: it finds an official number
 * again, and it's what's stored of a card or a child's pictures, which are few enough to try one by one.
 */
export function digestSecret(secret: string): string {
  return createHmac("sha256", getKey()).update(secret).digest("hex");
}
