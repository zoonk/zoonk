import "server-only";
import { db } from "@zoonk/db";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { isCourseTestKey } from "../../library/lessons/course-test/course-test-identity";
import { type HeldLesson, type WritingPayer } from "../jobs";
import { dropTired } from "../money/tried-enough";
import { isPutAway, startLessons } from "./course-work";
import { type NotHeld, holdLessons } from "./hold-writing";

type Named = {
  beside?: readonly string[];
  courseId: string;
  /** What failed before they asked, or died with its run, is written again. What fails now waits for them. */
  isFirst: boolean;
  payer: WritingPayer;
  requestId: string;
};

async function listUnwritten({
  beside = [],
  courseId,
  isFirst,
  payer: { organizationId },
}: Omit<Named, "requestId">): Promise<string[]> {
  if (await isPutAway(db, { courseId, organizationId })) {
    return [];
  }

  const inCourse = await db.query.chapterLessons.findMany({
    columns: { lessonId: true },
    // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
    orderBy: { chapter: { createdAt: "asc" }, position: "asc", lessonId: "asc" },
    where: { chapter: { courses: { courseId } } },
    with: { lesson: { columns: { identityKey: true, specStatus: true } } },
  });

  // The questions of a law's course are in its outline from the start, and are planned once its lessons are there.
  const placed = inCourse.filter(
    ({ lesson }) => !isCourseTestKey(lesson.identityKey) || lesson.specStatus === "completed",
  );

  const lessonIds = [...placed.map(({ lessonId }) => lessonId), ...beside];
  const states = await getLessonGenerationStates(lessonIds);
  const wanted = new Set(isFirst ? ["failed", "generating", "notStarted"] : ["notStarted"]);
  return lessonIds.filter((id) => wanted.has(states.get(id)?.status ?? ""));
}

/**
 * Internal workflow bridge: one at a time, so a limit with room for three of five writes three. `waiting`
 * ones ask again, and get the same hold.
 */
export async function holdNamedLessons({
  beside,
  courseId,
  isFirst,
  payer,
  requestId,
}: Named): Promise<{ held: HeldLesson[]; waiting: string[] }> {
  const now = new Date();
  const { organizationId } = payer;
  const unwritten = await listUnwritten({ beside, courseId, isFirst, payer });
  const lessonIds = await dropTired(db, { lessonIds: unwritten, now, organizationId });

  const asked = await lessonIds.reduce<
    Promise<{ answer: NotHeld | { lessons: HeldLesson[]; status: "held" }; lessonId: string }[]>
  >(async (earlier, lessonId) => {
    const answers = await earlier;

    const answer = await db.transaction((tx) =>
      holdLessons(tx, { lessonIds: [lessonId], now, payer, requestId }),
    );

    return [...answers, { answer, lessonId }];
  }, Promise.resolve([]));

  const held = asked.flatMap(({ answer }) => (answer.status === "held" ? answer.lessons : []));

  if (held.length > 0) {
    const starting = held.map(({ lessonId }) => lessonId);

    await db.transaction((tx) =>
      startLessons(tx, { by: requestId, courseId, lessonIds: starting, organizationId }),
    );
  }

  return {
    held,
    waiting: asked.flatMap(({ answer, lessonId }) => (answer.status === "held" ? [] : [lessonId])),
  };
}
