import { FreshVisit } from "@/components/app/fresh-visit";
import { PeopleFound } from "@/components/people/people-found";
import { StepSkeleton } from "@/components/steps/step-page";
import { getOffer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { PAST_PARAM, getRequiredPath } from "@/lib/required-paths";
import { getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/add/[listId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your list") };
}

async function Found({ params, searchParams }: Props) {
  const [company, { listId }, locale, query] = await Promise.all([
    getMyPlace({ params, place: "people" }),
    params,
    getAppLocale(),
    searchParams,
  ]);

  const past = query[PAST_PARAM];

  const [answer, offer] = await Promise.all([
    getPeopleList({ company: company.address, listId }),
    getOffer(params),
  ]);

  // Somebody added it already, and the list of people says how far it got.
  if (answer.status === "refused") {
    redirect({ href: getCompanyPath(company.address, "/people"), locale });
  }

  return (
    <FreshVisit>
      <PeopleFound
        back={isUuid(past) ? getRequiredPath(company.address, `/past/${past}`) : undefined}
        company={company}
        list={readyOrMissing(answer)}
        offer={offer}
      />
    </FreshVisit>
  );
}

export default function PeopleFoundPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <Found params={params} searchParams={searchParams} />
    </Suspense>
  );
}
