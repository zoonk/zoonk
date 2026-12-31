import { BringPeople } from "@/components/setup/bring-people";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getSetupSchool } from "@/lib/setup-school";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type SchoolStart } from "@zoonk/core/schools/schools/school-start";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/setup/[schoolId]/people">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Where are your classes now?") };
}

/** "6º ano A": of the grade in the middle, whose lessons most people picture. Where there's only one, it says nothing. */
function nameExampleClass({ grades, languages }: SchoolStart, language: string): string {
  const middle = grades[Math.floor(grades.length / 2)];

  return middle && grades.length > 1
    ? `${readName({ language, languages, name: middle.name })} A`
    : "A";
}

async function Bring({ params }: Pick<Props, "params">) {
  const { schoolId } = await params;
  const { school, start } = await getSetupSchool(schoolId);

  return (
    <BringPeople
      alone={start.kind === "solo"}
      exampleClass={nameExampleClass(start, await getAppLocale())}
      school={school}
      schoolId={schoolId}
    />
  );
}

export default async function BringPeoplePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <StepPage title={t("Where are your classes now?")}>
          <ListSkeleton rows={4} />
        </StepPage>
      }
    >
      <Bring params={params} />
    </Suspense>
  );
}
