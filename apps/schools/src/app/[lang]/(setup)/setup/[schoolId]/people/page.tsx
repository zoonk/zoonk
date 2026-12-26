import { BringPeople } from "@/components/setup/bring-people";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getSetupSchool } from "@/lib/setup-school";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/setup/[schoolId]/people">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Bring your people") };
}

async function Bring({ params }: Pick<Props, "params">) {
  const { schoolId } = await params;
  const { school, start } = await getSetupSchool(schoolId);
  return <BringPeople alone={start.kind === "solo"} school={school} schoolId={schoolId} />;
}

export default async function BringPeoplePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <StepPage title={t("Bring your people")}>
          <ListSkeleton rows={4} />
        </StepPage>
      }
    >
      <Bring params={params} />
    </Suspense>
  );
}
