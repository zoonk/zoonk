import { LetStudentsIn } from "@/components/setup/alone/let-students-in";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSetupSchool } from "@/lib/setup-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getAdmission } from "@zoonk/core/schools/alone/get-admission";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/setup/[schoolId]/students">;

const COUNTRY_CODE = 2;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Let your students log in") };
}

async function Questions({ params }: Pick<Props, "params">) {
  const { schoolId } = await params;

  const [{ start }, person] = await Promise.all([getSetupSchool(schoolId), getSignedInPerson()]);

  // A school's students come in with its own agreement.
  if (start.kind !== "solo") {
    notFound();
  }

  return (
    <LetStudentsIn
      admission={readyOrMissing(await getAdmission({ schoolId }))}
      country={start.place.slice(0, COUNTRY_CODE)}
      name={person?.name ?? ""}
      schoolId={schoolId}
    />
  );
}

export default function LetStudentsInPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <StepPage title="">
          <ListSkeleton rows={2} />
        </StepPage>
      }
    >
      <Questions params={params} />
    </Suspense>
  );
}
