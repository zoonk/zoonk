import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyTrainingLesson } from "@/components/training/lazy-training-lesson";
import { getCurrentSchool } from "@/lib/current-school";
import { getTrainingLessonPath } from "@/lib/library-paths";
import { getTrainingLesson } from "@zoonk/core/schools/training/get-training";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/library/training/[courseId]/[lessonId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson") };
}

async function TrainingLesson({ params }: Pick<Props, "params">) {
  const [{ courseId, lessonId }, current] = await Promise.all([params, getCurrentSchool()]);

  if (!isUuid(courseId) || !isUuid(lessonId)) {
    return <LessonNotFound />;
  }

  const answer = current
    ? await getTrainingLesson({ courseId, lessonId, schoolId: current.school.id })
    : { status: "signedOut" as const };

  if (answer.status === "signedOut") {
    return <LessonSignIn next={getTrainingLessonPath({ courseId, lessonId })} />;
  }

  return current && answer.status === "ready" ? (
    <DrawnMath content={answer.data.lesson}>
      <LazyTrainingLesson {...answer.data} schoolId={current.school.id} />
    </DrawnMath>
  ) : (
    <LessonNotFound />
  );
}

export default function TrainingLessonPage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <TrainingLesson params={params} />
    </Suspense>
  );
}
