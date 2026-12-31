import { getCompanyPath } from "@/lib/company-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";

/** First months are on the shelf, with everything else a company has to give. */
export default async function MovedPage({ params }: PageProps<"/[lang]/c/[company]/courses/path">) {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  permanentRedirect({ href: getCompanyPath(company, "/courses"), locale });
}
