import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassStagesScreen } from "@/components/writing/class-stages";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassStagesPath } from "@/lib/school-paths";
import { getClassStages } from "@zoonk/core/schools/writing/get-writing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/writing">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description:
        "Opens how each child of a class writes, while they learn to: what stage each one is at.",
      message: "How they write",
    }),
  };
}

async function Stages({ params }: Props) {
  const { classId } = await params;
  const answer = await getClassStages({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getClassStagesPath(classId)} />;
  }

  return <ClassStagesScreen classId={classId} seen={readyOrMissing(answer) ?? notFound()} />;
}

export default function ClassStagesPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Stages {...props} />
    </Suspense>
  );
}
