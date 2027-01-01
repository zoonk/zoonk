import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPageSkeleton } from "@/components/class/class-page-skeleton";
import { ClassTeacher, SubjectCards, TaughtCards } from "@/components/classes/subject-cards";
import { toClassView, toPerson } from "@/components/classes/to-class-view";
import { getClassSetupPath, getClassSubjectsPath } from "@/lib/class-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { getClassSetup, getTeachers } from "@zoonk/core/schools/classes/get-classes";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/subjects">, "params">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Subjects") };
}

async function Subjects({ params }: Params) {
  const [t, language, { classId }] = await Promise.all([getExtracted(), getAppLocale(), params]);
  const answer = isUuid(classId) ? await getClass({ classId }) : notFound();

  if (answer.status === "signedOut") {
    return <SignInGate next={getClassSubjectsPath(classId)} />;
  }

  const { languages, may, name, schoolId, taught } = readyOrMissing(answer);

  if (!may.changeClass) {
    return (
      <PlaceChildPage back={{ href: getClassPath(classId), label: name }} title={t("Subjects")}>
        <TaughtCards languages={languages} taught={taught} />
      </PlaceChildPage>
    );
  }

  const [setup, staff] = await Promise.all([getClassSetup({ classId }), getTeachers({ schoolId })]);

  const schoolClass = toClassView({ language, setup: readyOrMissing(setup) });
  const teachers = readyOrMissing(staff).teachers.map((teacher) => toPerson(teacher));

  return (
    <PlaceChildPage
      back={{
        href: getClassSetupPath(classId),
        label: t({
          description: "Opens what a class is set up with.",
          message: "Change the class",
        }),
      }}
      title={t("Subjects")}
    >
      {!schoolClass.isAlone && <ClassTeacher schoolClass={schoolClass} teachers={teachers} />}
      <SubjectCards schoolClass={schoolClass} teachers={teachers} />
    </PlaceChildPage>
  );
}

export default function ClassSubjectsPage({ params }: Params) {
  return (
    <Suspense fallback={<ClassPageSkeleton />}>
      <Subjects params={params} />
    </Suspense>
  );
}
