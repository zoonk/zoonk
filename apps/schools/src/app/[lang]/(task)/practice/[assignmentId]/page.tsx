import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyPractice } from "@/components/practice/lazy-practice";
import { WithOwnStudent } from "@/components/student-app/with-own-student";
import { getNextStop } from "@zoonk/core/schools/paths/get-paths";
import { getPractice } from "@zoonk/core/schools/work/get-own-work";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/practice/[assignmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[class-exercises] A few questions a teacher gives a class.",
      id: "schoolPractice",
      message: "Practice",
    }),
  };
}

async function OwnPractice({ params }: Props) {
  const { assignmentId } = await params;

  const [answer, onPath] = await Promise.all([
    getPractice({ assignmentId }),
    getNextStop({ assignmentId }),
  ]);

  if (answer.status === "signedOut") {
    return <LessonSignIn next={null} />;
  }

  return answer.status === "ready" && answer.data ? (
    <WithOwnStudent>
      <LazyPractice
        assignmentId={assignmentId}
        key={assignmentId}
        next={onPath?.next ?? null}
        practice={answer.data}
      />
    </WithOwnStudent>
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
