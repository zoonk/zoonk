import { getCoursePath } from "@/lib/training-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";

/** It's part of the course's own page, where an emailed link still leads. */
export default async function MovedPage({
  params,
}: PageProps<"/[lang]/c/[company]/courses/[training]/still-right">) {
  const [{ company, training: trainingId }, locale] = await Promise.all([params, getAppLocale()]);
  permanentRedirect({ href: getCoursePath({ company, trainingId }), locale });
}
