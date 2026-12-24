import { setCookie } from "@zoonk/utils/cookies";

/**
 * Beside the private link's own cookie, which scripts can't read: a page nobody has claimed keeps the
 * room of its bar in its first HTML, before anything about it is known.
 */
export const PRIVATE_PAGE_COOKIE = "zoonk-private-page";

export const PRIVATE_PAGE_HINT = `${PRIVATE_PAGE_COOKIE}=1`;
export const PRIVATE_PAGE_ATTRIBUTE = "data-private-page";

/** The page has an owner now, so it's nobody's private page anymore. */
export async function forgetPrivatePage(): Promise<void> {
  await setCookie(PRIVATE_PAGE_COOKIE, "", { maxAge: 0 });
}
