import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect, redirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/waiting">;

/** Whoever leads a team has no page of everybody, and answers on Home. */
async function ToWhoWaits({ params }: Pick<Props, "params">) {
  const [{ company }, locale, mine] = await Promise.all([
    params,
    getAppLocale(),
    getMyCompany(params),
  ]);

  return mine && runsCompany(mine)
    ? permanentRedirect({ href: getCompanyPath(company, "/people"), locale })
    : redirect({ href: getCompanyPath(company), locale });
}

/** Each email about somebody who asked to join leads here. */
export default function WaitingPeoplePage({ params }: Props) {
  return (
    <Suspense>
      <ToWhoWaits params={params} />
    </Suspense>
  );
}
