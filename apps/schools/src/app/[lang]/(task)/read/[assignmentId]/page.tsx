import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyReadAloud } from "@/components/reading/lazy-read-aloud";
import { WithOwnStudent } from "@/components/student-app/with-own-student";
import { getReadAloud } from "@zoonk/core/schools/work/get-own-work";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/read/[assignmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "[noun] A text a child reads out loud.", message: "Reading aloud" }),
  };
}

async function OwnReading({ params }: Props) {
  const { assignmentId } = await params;
  const answer = await getReadAloud({ assignmentId });

  if (answer.status === "signedOut") {
    return <LessonSignIn next={null} />;
  }

  return answer.status === "ready" && answer.data ? (
    <WithOwnStudent>
      <LazyReadAloud assignmentId={assignmentId} key={assignmentId} task={answer.data} />
    </WithOwnStudent>
  ) : (
    <LessonNotFound />
  );
}

export default function ReadPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <OwnReading {...props} />
    </Suspense>
  );
}
