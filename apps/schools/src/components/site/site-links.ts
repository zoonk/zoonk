import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";

/** A page of zoonk.com, in the reader's language. */
export async function getZoonkUrl(
  path: "/privacy" | "/settings/privacy" | "/support" | "/terms",
): Promise<string> {
  const locale = await getAppLocale();
  return `${SITE_URL}${locale === DEFAULT_LOCALE ? "" : `/${locale}`}${path}`;
}
