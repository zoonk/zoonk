import "server-only";
import { db } from "@zoonk/db";
import {
  type LessonGenerationState,
  canRedraftLesson,
  getLessonGenerationStates,
} from "../generation/lesson-generation-state";
import { IS_READING_LESSON } from "./reading/reading-lesson-identity";

type Neighbor = { lessonId: string; state: LessonGenerationState | undefined };

const NO_NEIGHBORS: { after: Neighbor | null; before: Neighbor[] } = { after: null, before: [] };

/**
 * The lessons around one in its chapter, those before it from the nearest back. Reading lessons are
 * left out: no other lesson is written from one, and many learners' plans have none.
 */
async function findNeighbors(lessonId: string): Promise<typeof NO_NEIGHBORS> {
  const lesson = await db.query.lessons.findFirst({
    columns: { homeChapterId: true, targetLanguage: true },
    where: { id: lessonId },
  });

  if (!lesson?.homeChapterId || !lesson.targetLanguage) {
    return NO_NEIGHBORS;
  }

  const rows = await db.query.chapterLessons.findMany({
    columns: { lessonId: true },
    orderBy: { position: "asc" },
    where: {
      OR: [{ lessonId }, { lesson: { NOT: IS_READING_LESSON } }],
      chapterId: lesson.homeChapterId,
    },
  });

  const ids = rows.map((row) => row.lessonId);
  const place = ids.indexOf(lessonId);

  if (place === -1) {
    return NO_NEIGHBORS;
  }

  const states = await getLessonGenerationStates(ids);
  const toNeighbor = (id: string): Neighbor => ({ lessonId: id, state: states.get(id) });
  const next = ids[place + 1];

  return {
    after: next ? toNeighbor(next) : null,
    before: ids
      .slice(0, place)
      .toReversed()
      .map((id) => toNeighbor(id)),
  };
}

export type LessonToWaitFor = { lessonId: string; runId: string | null };

/**
 * Internal workflow bridge: the nearest earlier lesson of the chapter that a language lesson has to
 * be written after, since its writer reads what the ones before it taught. `runId` is the run
 * writing it, or null when nobody is. A lesson that failed or was set aside is never waited for.
 */
export async function findLessonBefore(lessonId: string): Promise<LessonToWaitFor | null> {
  const { before } = await findNeighbors(lessonId);

  const unwritten = before.find(
    ({ state }) => state?.status === "generating" || canRedraftLesson(state),
  );

  if (!unwritten) {
    return null;
  }

  const { lessonId: id, state } = unwritten;
  return { lessonId: id, runId: state?.status === "generating" ? state.runId : null };
}

/**
 * How many lessons the run a learner asks for writes: theirs, the ones before it nobody has written
 * and the one after. What admits the run claims the cost of them all.
 */
export async function countLessonsToWrite(lessonId: string): Promise<number> {
  const { after, before } = await findNeighbors(lessonId);
  const around = after ? [...before, after] : before;
  return 1 + around.filter(({ state }) => canRedraftLesson(state)).length;
}

/** Internal workflow bridge: the chapter's next lesson, when nobody has written it or is writing it. */
export async function findUnwrittenLessonAfter(lessonId: string): Promise<string | null> {
  const { after } = await findNeighbors(lessonId);
  return after && canRedraftLesson(after.state) ? after.lessonId : null;
}
