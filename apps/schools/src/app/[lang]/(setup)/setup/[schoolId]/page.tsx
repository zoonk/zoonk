import { ConfirmSchool } from "@/components/setup/confirm-school";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getSetupSchool } from "@/lib/setup-school";
import { countTerms } from "@zoonk/core/schools/places/place-words";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/setup/[schoolId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("How your school works") };
}

async function Confirm({ params }: Pick<Props, "params">) {
  const { schoolId } = await params;
  const language = await getAppLocale();

  const [{ school, start }, words] = await Promise.all([
    getSetupSchool(schoolId),
    getSchoolWords({ language, schoolId }),
  ]);

  return (
    <ConfirmSchool
      school={school}
      schoolId={schoolId}
      start={start}
      terms={words ? countTerms({ count: start.terms, language, words }) : ""}
    />
  );
}

export default async function ConfirmSchoolPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <StepPage title={t("Here’s how your school works")}>
          <ListSkeleton />
        </StepPage>
      }
    >
      <Confirm params={params} />
    </Suspense>
  );
}
