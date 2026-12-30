import { hasSessionCookie } from "@zoonk/auth/cookies";
import { PERSON_TABS } from "@zoonk/learner-web/people/person-tab-list";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

const PERSON_PATH = new RegExp(
  `^/(?<locale>${SUPPORTED_LOCALES.join("|")})/@(?<username>[^/]+)(?<page>/.*)?$`,
  "u",
);

/** `/page` and its tabs. Any other address under it is a page of its own. */
const OWN_PATH = new RegExp(
  `^/(?<locale>${SUPPORTED_LOCALES.join("|")})/page(?<page>/(?:${PERSON_TABS.join("|")})(?:/.*)?)?$`,
  "u",
);

const SHARE_CARD = "/share-card";

/** One's own page before there's a username: shorter than any username may be. */
export const OWN_PAGE_KEY = "me";

/**
 * `/@name` is two pages. A visitor's is written once and kept for everyone. Whoever has a session
 * gets one that reads what's theirs: their own page to edit, or someone else's with their follow.
 * The cookie only picks which one answers; that page checks the session itself.
 */
export function getPersonPathname(
  resolved: string,
  request: Pick<NextRequest, "cookies">,
): string | null {
  const own = OWN_PATH.exec(resolved)?.groups;

  if (own) {
    return `/${own.locale}/readers/${OWN_PAGE_KEY}${own.page ?? ""}`;
  }

  const { locale, page = "", username } = PERSON_PATH.exec(resolved)?.groups ?? {};

  if (!locale || !username) {
    return null;
  }

  const isReader = page !== SHARE_CARD && hasSessionCookie(request.cookies);
  return `/${locale}/${isReader ? "readers" : "people"}/${username.toLowerCase()}${page}`;
}
