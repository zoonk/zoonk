import { ListPage } from "@/components/app/list-page";
import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { MyMarks } from "@/components/marks/my-marks";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSharedMarks } from "@zoonk/core/schools/marks/get-marks";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A student's own marks.", message: "My grades" }) };
}

/** Under its subjects, or a place of its own where a student has no lessons and so no subjects. */
async function Marks({ back }: { back: { href: string; label: string } }) {
  const [language, me, current] = await Promise.all([
    getAppLocale(),
    getMyName(),
    getCurrentSchool(),
  ]);

  if (!me?.isStudent) {
    return <SignInGate isStudents next="/my-marks" />;
  }

  const [answer, words] = await Promise.all([
    getSharedMarks({ personId: me.personId }),
    getSchoolWords({ language, schoolId: me.schoolId }),
  ]);

  const marks = <MyMarks marks={readyOrMissing(answer)} words={words} />;

  return current?.school.hasLessons ? (
    <PlaceChildPage back={back} title={words?.myMarks}>
      {marks}
    </PlaceChildPage>
  ) : (
    <SchoolRootPage title={words?.myMarks}>{marks}</SchoolRootPage>
  );
}

export default async function MyMarksPage() {
  const t = await getExtracted();
  const back = { href: "/subjects", label: t("Subjects") };

  return (
    <ListPage back={back}>
      <Marks back={back} />
    </ListPage>
  );
}
