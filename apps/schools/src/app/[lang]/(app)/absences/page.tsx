import { AbsenceList } from "@/components/absences/absence-list";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getAbsences } from "@zoonk/core/schools/absences/get-absences";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/absences">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "Children who are away without a reason.", message: "Away" }) };
}

async function Absences({ searchParams }: Pick<Props, "searchParams">) {
  const [{ school }, current] = await Promise.all([searchParams, getCurrentSchool()]);
  const schoolId = isUuid(school) ? school : current?.school.id;

  if (!schoolId) {
    return <SignInGate next="/absences" />;
  }

  const answer = await getAbsences({ schoolId });

  if (answer.status === "signedOut") {
    return <SignInGate next={`/absences?school=${schoolId}`} />;
  }

  const { absences, timeZone, today } = readyOrMissing(answer);

  return <AbsenceList absences={absences} schoolId={schoolId} timeZone={timeZone} today={today} />;
}

export default async function AbsencesPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      title={t({
        description: "The page of children who are away and nobody has explained yet.",
        message: "Away, and nobody knows why",
      })}
    >
      <Suspense
        fallback={
          <div aria-hidden="true" className="flex flex-col gap-4">
            <Skeleton className="h-52 rounded-2xl" />
            <Skeleton className="h-52 rounded-2xl" />
          </div>
        }
      >
        <Absences searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}
