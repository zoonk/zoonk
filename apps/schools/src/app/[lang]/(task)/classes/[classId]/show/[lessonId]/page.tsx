import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyShowLesson } from "@/components/room/lazy-room";
import { readId } from "@/lib/read-query";
import {
  getAskPath,
  getClassPlanPath,
  getGivePath,
  getGivenPath,
  getItemPath,
  getShowLessonPath,
} from "@/lib/school-paths";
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

function getExit({
  classId,
  givenId,
  isAsking,
  isGiving,
  itemId,
  lessonId,
  subjectId,
}: {
  classId: string;
  givenId: ReturnType<typeof readId>;
  isAsking: boolean;
  isGiving: boolean;
  itemId: ReturnType<typeof readId>;
  lessonId: string;
  subjectId: string;
}) {
  if (givenId) {
    return getGivenPath(givenId);
  }

  if (isGiving) {
    return getGivePath({ classId, lessonId, subjectId });
  }

  if (itemId) {
    return getItemPath({ itemId, subjectId });
  }

  return isAsking ? getAskPath({ classId, subjectId }) : getClassPlanPath(classId);
}

async function Lesson({ params, searchParams }: Props) {
  const [{ classId, lessonId }, { asking, given, giving, item, subject }] = await Promise.all([
    params,
    searchParams,
  ]);

  if (typeof subject !== "string" || !isUuid(subject) || !isUuid(lessonId)) {
    return <LessonNotFound />;
  }

  const answer = await getBoardLesson({ classSubjectId: subject, lessonId });

  if (answer.status === "signedOut") {
    return <LessonSignIn next={getShowLessonPath({ classId, lessonId, subjectId: subject })} />;
  }

  const exit = getExit({
    classId,
    givenId: readId(given),
    isAsking: Boolean(asking),
    isGiving: Boolean(giving),
    itemId: readId(item),
    lessonId,
    subjectId: subject,
  });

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
