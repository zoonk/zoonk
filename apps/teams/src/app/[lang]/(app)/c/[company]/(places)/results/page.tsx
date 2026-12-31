import { getCompanyPath } from "@/lib/company-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/results">;

async function ToHome({ params }: Pick<Props, "params">) {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  return permanentRedirect({ href: getCompanyPath(company), locale });
}

/** How many learned is on Home, who finished on each course, and the files under People. */
export default function ResultsPage({ params }: Props) {
  return (
    <Suspense>
      <ToHome params={params} />
    </Suspense>
  );
}
