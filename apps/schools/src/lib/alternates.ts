import { type PublicCode } from "@zoonk/core/schools/library/public-codes";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { createSiteAddresses } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { SCHOOLS_URL } from "@zoonk/utils/url";

const PAGES = [
  "/",
  "/features",
  "/features/teachers",
  "/features/students",
  "/features/families",
  "/features/principals",
  "/duolingo-for-schools",
  "/pricing",
  "/towns",
  "/safety",
  "/contact",
] as const;

export type SitePath = (typeof PAGES)[number];

type PublicCodeAddress = Pick<PublicCode, "code" | "language" | "where">;

/** A code's page, by its path without the language. */
export function getCodePath({ code, where }: Omit<PublicCodeAddress, "language">) {
  return `/codes/${where}/${code}` as const;
}

/** It exists only in its curriculum's language. */
export function getCodeUrl({ language, ...at }: PublicCodeAddress): string {
  return new URL(getPathname({ href: getCodePath(at), locale: language }), SCHOOLS_URL).toString();
}

export const { getAlternates, listPages } = createSiteAddresses({
  getUrl: (page) => new URL(getPathname(page), SCHOOLS_URL).toString(),
  locales: SUPPORTED_LOCALES,
  paths: PAGES,
});
