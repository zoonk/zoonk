import { getCompanyPath } from "@/lib/company-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";

/** A company's own AI is in Settings. */
export default async function MovedPage({
  params,
}: PageProps<"/[lang]/c/[company]/courses/new/your-ai">) {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  permanentRedirect({ href: getCompanyPath(company, "/settings/your-ai"), locale });
}
