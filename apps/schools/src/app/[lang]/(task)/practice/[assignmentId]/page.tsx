import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyPractice } from "@/components/practice/lazy-practice";
import { getPracticePath } from "@/lib/school-paths";
import { getPractice } from "@zoonk/core/schools/work/get-own-work";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/practice/[assignmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "[noun] A few questions a teacher gave.", message: "Practice" }),
  };
}

async function OwnPractice({ params }: Props) {
  const { assignmentId } = await params;
  const answer = await getPractice({ assignmentId });

  if (answer.status === "signedOut") {
    return <LessonSignIn next={getPracticePath(assignmentId)} />;
  }

  return answer.status === "ready" && answer.data ? (
    <LazyPractice assignmentId={assignmentId} key={assignmentId} practice={answer.data} />
  ) : (
    <LessonNotFound />
  );
}

export default function PracticePage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <main className="bg-background flex min-h-dvh flex-col">
        <OwnPractice {...props} />
      </main>
    </Suspense>
  );
}
