import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { readClassSetup } from "@/components/classes/read-class-setup";
import { Timetable } from "@/components/classes/timetable";
import { toClassView } from "@/components/classes/to-class-view";
import { getClassPath, getTimetablePath } from "@/lib/school-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/timetable">, "params">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Timetable") };
}

async function ClassTimetable({ params }: Params) {
  const [person, { classId }] = await Promise.all([getSignedInPerson(), params]);

  if (!person) {
    return <SignInGate next={getTimetablePath(classId)} />;
  }

  const [t, language, setup] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    readClassSetup(classId),
  ]);

  return (
    <PlaceChildPage
      back={{ href: getClassPath(classId), label: setup.name }}
      subtitle={setup.name}
      title={t("Timetable")}
    >
      <Timetable schoolClass={toClassView({ language, setup })} />
    </PlaceChildPage>
  );
}

export default function TimetablePage({ params }: Params) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <ClassTimetable params={params} />
    </Suspense>
  );
}
