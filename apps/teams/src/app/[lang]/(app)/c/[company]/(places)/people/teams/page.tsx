import { getCompanyPath } from "@/lib/company-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/teams">;

async function ToPeople({ params }: Pick<Props, "params">) {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  return permanentRedirect({ href: getCompanyPath(company, "/people?teams=all"), locale });
}

/** Teams are on People, over everybody. */
export default function TeamsPage({ params }: Props) {
  return (
    <Suspense>
      <ToPeople params={params} />
    </Suspense>
  );
}
