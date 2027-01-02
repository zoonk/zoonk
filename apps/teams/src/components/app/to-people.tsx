import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { PLACE_PATHS, runsCompany } from "@/lib/places";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Props = {
  /** Where whoever only leads a team has the same job. */
  forLeads: string;
  /** Where it is for whoever runs training. */
  forRuns: string;
  params: Promise<{ company: string }>;
};

/** Never a permanent one: a browser would keep it after somebody's role changes. */
async function Leave({ forLeads, forRuns, params }: Props) {
  const [{ company }, locale, mine] = await Promise.all([
    params,
    getAppLocale(),
    getMyCompany(params),
  ]);

  const toPath = () => {
    if (mine && runsCompany(mine)) {
      return forRuns;
    }

    return mine?.leads ? forLeads : PLACE_PATHS.home;
  };

  return redirect({ href: getCompanyPath(company, toPath()), locale });
}

/** For a page about people that moved, so a link somebody was sent leads to theirs. */
export function ToPeople(props: Props) {
  return (
    <Suspense>
      <Leave {...props} />
    </Suspense>
  );
}
