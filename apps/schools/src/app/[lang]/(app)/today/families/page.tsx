import { FamilyRequests } from "@/components/absences/family-requests";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { FamiliesWaiting } from "@/components/today/families-waiting";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getFamilyRequests } from "@zoonk/core/schools/absences/get-absences";
import { getFamiliesWaiting } from "@zoonk/core/schools/today/get-school-day";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/today/families">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Families waiting") };
}

async function Families({ searchParams }: Pick<Props, "searchParams">) {
  const [t, { school: schoolId }] = await Promise.all([getExtracted(), searchParams]);

  if (!isUuid(schoolId)) {
    return notFound();
  }

  const [answer, requests] = await Promise.all([
    getFamiliesWaiting({ schoolId }),
    getFamilyRequests({ schoolId }),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next="/today" />;
  }

  const seen = readyOrMissing(answer);
  const asked = requests.status === "ready" ? requests.data : [];

  return asked.length + seen.waiting.length === 0 ? (
    <CoverShelf>
      <SchoolCover picture={getKindPicture("nothing")} title={t("No family is waiting")} />
    </CoverShelf>
  ) : (
    <div className="flex flex-col gap-10">
      {asked.length > 0 && <FamilyRequests requests={asked} />}
      {seen.waiting.length > 0 && <FamiliesWaiting schoolId={schoolId} seen={seen} />}
    </div>
  );
}

export default async function FamiliesWaitingPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={t("Families waiting")}>
      <Suspense fallback={<ListSkeleton />}>
        <Families searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}
