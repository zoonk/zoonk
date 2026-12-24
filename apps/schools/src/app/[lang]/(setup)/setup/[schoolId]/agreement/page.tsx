import { AgreementStep } from "@/components/setup/agreement-step";
import { AgreementWords } from "@/components/setup/agreement-words";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSetupSchool } from "@/lib/setup-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getAgreement } from "@zoonk/core/schools/schools/get-school-start";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/setup/[schoolId]/agreement">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your students’ records") };
}

async function Agreement({ params }: Pick<Props, "params">) {
  const { schoolId } = await params;

  const [{ school }, agreement, person] = await Promise.all([
    getSetupSchool(schoolId),
    getAgreement({ schoolId }),
    getSignedInPerson(),
  ]);

  return (
    <AgreementStep
      agreement={readyOrMissing(agreement)}
      name={person?.name ?? ""}
      school={school}
      schoolId={schoolId}
    >
      <AgreementWords />
    </AgreementStep>
  );
}

export default async function AgreementPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <StepPage title={t("Who answers for your students’ records?")}>
          <ListSkeleton />
        </StepPage>
      }
    >
      <Agreement params={params} />
    </Suspense>
  );
}
