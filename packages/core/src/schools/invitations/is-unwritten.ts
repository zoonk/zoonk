import { normalizeEmailAddress } from "@zoonk/utils/string";

/**
 * Whether an address is only what an account asked to join from. Its owner typed the name beside it, so it's nobody's
 * on the school's list until the school writes it on that person's page.
 */
export function isUnwritten({
  email,
  emails,
  ownEmail,
}: {
  email: string;
  /** What the school wrote on that person's page. */
  emails: readonly string[];
  /** The account's. */
  ownEmail: string;
}): boolean {
  const isOwn = (one: string) => normalizeEmailAddress(one) === normalizeEmailAddress(ownEmail);
  return isOwn(email) && !emails.some((one) => isOwn(one));
}
