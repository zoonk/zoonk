import { SchoolOnly } from "@/components/app/school-only";
import { NewClass, NewClassSkeleton } from "@/components/classes/new-class";
import { canKeepClasses } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getNewClass } from "@zoonk/core/schools/classes/get-classes";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("New class") };
}

async function New({ schoolId }: { schoolId: string }) {
  const [language, answer] = await Promise.all([getAppLocale(), getNewClass({ schoolId })]);
  const { grades, isAlone, languages, subjects, takesNames } = readyOrMissing(answer);
  const read = (name: Record<string, string>) => readName({ language, languages, name });

  return (
    <NewClass
      grades={grades.map(({ name, ...grade }) => ({ ...grade, name: read(name), names: name }))}
      isAlone={isAlone}
      schoolId={schoolId}
      subjects={subjects.map(({ key, name }) => ({ key, name: read(name) }))}
      takesNames={takesNames}
    />
  );
}

export default async function NewClassPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/classes",
        label: t({ description: "The groups of students a school teaches.", message: "Classes" }),
      }}
      header={<span className="sr-only">{t("New class")}</span>}
    >
      <Suspense fallback={<NewClassSkeleton />}>
        <SchoolOnly can={canKeepClasses} next="/classes/new">
          {({ school }) => <New schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
