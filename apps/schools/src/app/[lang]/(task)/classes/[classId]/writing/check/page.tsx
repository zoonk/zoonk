import { LessonSignIn } from "@/components/lesson/lesson-stops";
import { StageCheck } from "@/components/writing/stage-check";
import { getStageCheckPath } from "@/lib/check-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassStages } from "@zoonk/core/schools/writing/get-writing";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/writing/check">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description:
        "[button] A teacher goes through what each child of a class wrote, to say how each one writes.",
      message: "Check their writing",
    }),
  };
}

async function Check({ params }: Props) {
  const { classId } = await params;
  const answer = await getClassStages({ classId });

  if (answer.status === "signedOut") {
    return <LessonSignIn next={getStageCheckPath(classId)} />;
  }

  const seen = readyOrMissing(answer);

  if (!seen?.mayCheck) {
    notFound();
  }

  return <StageCheck classId={classId} seen={seen} />;
}

export default function StageCheckPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Check {...props} />
    </Suspense>
  );
}
