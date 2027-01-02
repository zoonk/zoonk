import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { getAuthSecret } from "@zoonk/auth/auth-secret";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;
const TAG_BYTES = 16;
/** Names the key in every sealed text, so what an older one closed can be told apart. */
const VERSION = "1";

/**
 * Made from the login secret, so there's one secret to keep. With another login secret nothing sealed
 * opens and no printed card works: seal everything again with the new one before it changes.
 */
function getKey(): Buffer {
  const secret = getAuthSecret();

  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is missing, so a school's records can't be sealed.");
  }

  return Buffer.from(hkdfSync("sha256", secret, "", "zoonk-schools-records", KEY_BYTES));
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

  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(iv, "base64url"), {
    authTagLength: TAG_BYTES,
  });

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
