import { setCookie } from "@zoonk/utils/cookies";

/**
 * Beside the private link's own cookie, which scripts can't read: what a page nobody has claimed shows
 * in its first HTML, before anything about it is known. `made` is a page we wrote, under its bar;
 * `setup` a company whose website was just typed.
 */
export const PRIVATE_PAGE_COOKIE = "zoonk-private-page";

export type PrivatePageHint = "made" | "setup";

export const PRIVATE_PAGE_ATTRIBUTE = "data-private-page";

/** The page has an owner now, so it's nobody's private page anymore. */
export async function forgetPrivatePage(): Promise<void> {
  await setCookie(PRIVATE_PAGE_COOKIE, "", { maxAge: 0 });
}
