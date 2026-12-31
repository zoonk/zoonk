import { getCompanyPath } from "@/lib/company-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/link">;

async function ToAdd({ params }: Pick<Props, "params">) {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  return permanentRedirect({ href: getCompanyPath(company, "/people/add"), locale });
}

/** A link is made where people are brought in, and on a team's own page for that team. */
export default function LinkPage({ params }: Props) {
  return (
    <Suspense>
      <ToAdd params={params} />
    </Suspense>
  );
}
