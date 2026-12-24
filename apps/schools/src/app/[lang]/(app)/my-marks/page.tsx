import { SignInGate } from "@/components/app/sign-in-gate";
import { MyMarks } from "@/components/marks/my-marks";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSharedMarks } from "@zoonk/core/schools/marks/get-marks";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A student's own marks.", message: "My grades" }) };
}

async function Marks({ back }: { back: { href: string; label: string } }) {
  const [language, me] = await Promise.all([getAppLocale(), getMyName()]);

  if (!me?.isStudent) {
    return <SignInGate isStudents next="/my-marks" />;
  }

  const [answer, words] = await Promise.all([
    getSharedMarks({ personId: me.personId }),
    getSchoolWords({ language, schoolId: me.schoolId }),
  ]);

  return (
    <PlaceChildPage back={back} title={words?.myMarks}>
      <MyMarks marks={readyOrMissing(answer)} words={words} />
    </PlaceChildPage>
  );
}

export default async function MyMarksPage() {
  const t = await getExtracted();
  const back = { href: "/subjects", label: t("Subjects") };

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={back} title={<PendingTitle />}>
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Marks back={back} />
    </Suspense>
  );
}
