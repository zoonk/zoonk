import { SchoolOnly } from "@/components/app/school-only";
import { AgreementWords } from "@/components/setup/agreement-words";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { TownAgreement } from "@/components/town/town-agreement";
import { TownFirstStep } from "@/components/town/town-first-step";
import { canAddSchools } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { ADD_SCHOOLS_PATH, SCHOOLS_PATH, TOWN_AGREEMENT_PATH } from "@/lib/town-paths";
import { getTownStart } from "@zoonk/core/schools/town/get-town";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who answers for your schools’ records?") };
}

async function Agreement({ townId }: { townId: string }) {
  const [t, start, person] = await Promise.all([
    getExtracted(),
    getTownStart(townId).then(readyOrMissing),
    getSignedInPerson(),
  ]);

  if (start.confirmed === "yes") {
    return redirect({ href: ADD_SCHOOLS_PATH, locale: await getAppLocale() });
  }

  if (start.confirmed === "checking") {
    return <TownFirstStep confirmed="checking" />;
  }

  return (
    <TownAgreement name={person?.name ?? ""} schoolId={townId}>
      <p className="text-sm">
        {t("Only whoever signs for the town can say yes, for all of its schools.")}
      </p>
      <AgreementWords />
    </TownAgreement>
  );
}

export default async function TownAgreementPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: SCHOOLS_PATH, label: t("Schools") }}
      measure="column"
      title={t("Who answers for your schools’ records?")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <SchoolOnly can={canAddSchools} next={TOWN_AGREEMENT_PATH}>
          {({ school }) => <Agreement townId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
