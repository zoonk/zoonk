import { createHash, timingSafeEqual } from "node:crypto";

const HTTP_WHITESPACE_AROUND = /^[\t\n\r ]+|[\t\n\r ]+$/gu;

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/**
 * Whether a request header carries the secret our apps share. HTTP drops a header value's
 * surrounding whitespace, so the configured value is compared without it too. The fixed-size
 * digests keep the comparison constant-time when the lengths differ.
 */
export function matchesSharedSecret(
  configured: string | undefined,
  supplied: string | null,
): boolean {
  const expected = configured?.replaceAll(HTTP_WHITESPACE_AROUND, "");

  if (!expected || !supplied) {
    return false;
  }

  return timingSafeEqual(digest(expected), digest(supplied));
}

/** The header the blog's server sends its newsletter signups with, holding `NEWSLETTER_SIGNUP_SECRET`. */
export const NEWSLETTER_SECRET_HEADER = "x-zoonk-newsletter-secret";

/** The header the companies' landing site asks for a page with, holding `BRAND_PAGES_SECRET`. */
export const BRAND_PAGES_SECRET_HEADER = "x-zoonk-brand-pages-secret";
