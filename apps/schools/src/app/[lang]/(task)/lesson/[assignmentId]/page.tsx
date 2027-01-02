import { LazyStudentLesson } from "@/components/lesson/lazy-student-lesson";
import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { WithOwnStudent } from "@/components/student-app/with-own-student";
import { getNextStop } from "@zoonk/core/schools/paths/get-paths";
import { getStudentLesson } from "@zoonk/core/schools/work/student-lesson";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/lesson/[assignmentId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { assignmentId } = await params;
  const [t, given] = await Promise.all([getExtracted(), getStudentLesson({ assignmentId })]);
  return { title: given.status === "ready" ? given.data.lesson.title : t("Lesson") };
}

async function StudentLesson({ params }: Pick<Props, "params">) {
  const { assignmentId } = await params;

  const [given, onPath] = await Promise.all([
    getStudentLesson({ assignmentId }),
    getNextStop({ assignmentId }),
  ]);

  if (given.status === "signedOut") {
    return <LessonSignIn next={null} />;
  }

  return given.status === "ready" ? (
    <WithOwnStudent>
      <DrawnMath content={given.data.lesson}>
        <LazyStudentLesson {...given.data} onPath={onPath} />
      </DrawnMath>
    </WithOwnStudent>
  ) : (
    <LessonNotFound />
  );
}

export default function LessonPage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <StudentLesson params={params} />
    </Suspense>
  );
}
