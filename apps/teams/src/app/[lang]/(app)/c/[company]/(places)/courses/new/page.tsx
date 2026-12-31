import { getCompanyPath } from "@/lib/company-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";

/** The field on Courses starts one. */
export default async function MovedPage({ params }: PageProps<"/[lang]/c/[company]/courses/new">) {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  permanentRedirect({ href: getCompanyPath(company, "/courses"), locale });
}
