import { FreshVisit } from "@/components/app/fresh-visit";
import { PeopleFound } from "@/components/people/people-found";
import { StepPage } from "@/components/steps/step-page";
import { getOffer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/add/[listId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your list") };
}

async function Found({ params }: Pick<Props, "params">) {
  const [company, { listId }, locale] = await Promise.all([
    getMyPlace({ params, place: "people" }),
    params,
    getAppLocale(),
  ]);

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
      <PeopleFound company={company} list={readyOrMissing(answer)} offer={offer} />
    </FreshVisit>
  );
}

export default function PeopleFoundPage({ params }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Found params={params} />
    </Suspense>
  );
}
