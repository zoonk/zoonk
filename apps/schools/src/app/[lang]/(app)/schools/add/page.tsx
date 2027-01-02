import { SchoolOnly } from "@/components/app/school-only";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { PickSchools } from "@/components/town/pick-schools";
import { canAddSchools } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { ADD_SCHOOLS_PATH, SCHOOLS_PATH, TOWN_AGREEMENT_PATH } from "@/lib/town-paths";
import { getTownChoices, getTownStart } from "@zoonk/core/schools/town/get-town";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Add schools") };
}

async function Pick({ townId }: { townId: string }) {
  const [choices, start] = await Promise.all([getTownChoices(townId), getTownStart(townId)]);

  return readyOrMissing(start).confirmed === "yes" ? (
    <PickSchools first={readyOrMissing(choices)} townId={townId} />
  ) : (
    redirect({ href: TOWN_AGREEMENT_PATH, locale: await getAppLocale() })
  );
}

export default async function AddSchoolsPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: SCHOOLS_PATH, label: t("Schools") }}
      measure="column"
      title={t("Which schools are yours?")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <SchoolOnly can={canAddSchools} next={ADD_SCHOOLS_PATH}>
          {({ school }) => <Pick townId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
