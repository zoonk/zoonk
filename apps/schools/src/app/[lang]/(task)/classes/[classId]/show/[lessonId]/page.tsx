import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyShowLesson } from "@/components/room/lazy-room";
import { getAskPath, getClassPlanPath, getShowLessonPath } from "@/lib/school-paths";
import { getBoardLesson } from "@zoonk/core/schools/room/board-lesson";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/show/[lessonId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Show a lesson") };
}

async function Lesson({ params, searchParams }: Props) {
  const [{ classId, lessonId }, { asking, subject }] = await Promise.all([params, searchParams]);

  if (typeof subject !== "string" || !isUuid(subject) || !isUuid(lessonId)) {
    return <LessonNotFound />;
  }

  const answer = await getBoardLesson({ classSubjectId: subject, lessonId });

  if (answer.status === "signedOut") {
    return <LessonSignIn next={getShowLessonPath({ classId, lessonId, subjectId: subject })} />;
  }

  const exit = asking ? getAskPath({ classId, subjectId: subject }) : getClassPlanPath(classId);

  return answer.status === "ready" && answer.data ? (
    <LazyShowLesson classSubjectId={subject} exit={exit} key={lessonId} shown={answer.data} />
  ) : (
    <LessonNotFound />
  );
}

export default function ShowLessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Lesson {...props} />
    </Suspense>
  );
}
