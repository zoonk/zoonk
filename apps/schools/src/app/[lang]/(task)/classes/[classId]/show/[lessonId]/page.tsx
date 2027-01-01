import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { LazyShowLesson } from "@/components/room/lazy-room";
import { type PathsFor, getPathsPath } from "@/lib/learning-paths";
import { readGiveTo, readId, readPlanPlace } from "@/lib/read-query";
import {
  type ForClass,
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
  paths,
  to,
  topic,
  lessonId,
  subjectId,
}: {
  classId: string;
  givenId: ReturnType<typeof readId>;
  isAsking: boolean;
  paths: PathsFor | null;
  to: ReturnType<typeof readGiveTo> | null;
  topic: ForClass | undefined;
  lessonId: string;
  subjectId: string;
}) {
  if (givenId) {
    return getGivenPath(givenId);
  }

  if (paths) {
    return getPathsPath(paths);
  }

  if (to) {
    return getGivePath({ ...to, classId, lessonId, subjectId });
  }

  if (topic) {
    return getItemPath(topic);
  }

  return isAsking ? getAskPath({ classId, subjectId }) : getClassPlanPath(classId, { subjectId });
}

async function Lesson({ params, searchParams }: Props) {
  const [{ classId, lessonId }, query] = await Promise.all([params, searchParams]);

  const { asking, given, giving, item, subject } = query;
  const to = giving ? readGiveTo(query) : null;
  const itemId = readId(item);

  const paths = query.path
    ? {
        classId,
        classSubjectId: readId(query.path),
        personIds: readGiveTo(query).personIds,
        skillId: readId(query.skill),
      }
    : null;

  const topic = itemId
    ? { ...readPlanPlace(query), itemId, subjectId: readId(query.class) }
    : undefined;

  if (typeof subject !== "string" || !isUuid(subject) || !isUuid(lessonId)) {
    return <LessonNotFound />;
  }

  const answer = await getBoardLesson({ classSubjectId: subject, lessonId });

  if (answer.status === "signedOut") {
    return (
      <LessonSignIn
        next={getShowLessonPath({
          classId,
          from: (paths && { paths }) ?? (giving ? "giving" : topic),
          lessonId,
          subjectId: subject,
          to: to ?? undefined,
        })}
      />
    );
  }

  const exit = getExit({
    classId,
    givenId: readId(given),
    isAsking: Boolean(asking),
    lessonId,
    paths,
    subjectId: subject,
    to,
    topic,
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
