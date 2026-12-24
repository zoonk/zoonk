import { ConfirmSchool } from "@/components/setup/confirm-school";
import { StepPage, StepRowsSkeleton } from "@/components/setup/step-page";
import { getSetupSchool } from "@/lib/setup-school";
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
  const { school, start } = await getSetupSchool(schoolId);
  return <ConfirmSchool school={school} schoolId={schoolId} start={start} />;
}

export default async function ConfirmSchoolPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <StepPage title={t("Here’s how your school works")}>
          <StepRowsSkeleton />
        </StepPage>
      }
    >
      <Confirm params={params} />
    </Suspense>
  );
}
