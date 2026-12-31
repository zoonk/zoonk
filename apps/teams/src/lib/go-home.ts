import "server-only";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { getCompanyPath } from "./company-paths";

/** For a page whose job is on Home now, so a link somebody was sent still leads to it. */
export async function goHome(params: Promise<{ company: string }>): Promise<never> {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  return permanentRedirect({ href: getCompanyPath(company), locale });
}
