import { type SupportedLocale } from "@zoonk/utils/locale";
import { getPathname } from "../i18n/navigation";

/**
 * Where zoonk.com asks, once per company, to accept what it sees, and then comes back to `next`. A
 * company's own site asks before anything else, so it has no such page.
 */
export function getConsentPath({
  companySlug,
  locale,
  next,
}: {
  companySlug: string;
  locale: SupportedLocale;
  next: string;
}): string {
  const page: { pathname: string; query: Record<string, string> } = {
    pathname: "/continue",
    query: { host: `${companySlug}.zoonk.app`, main: "1", next },
  };

  return getPathname({ href: page, locale });
}
