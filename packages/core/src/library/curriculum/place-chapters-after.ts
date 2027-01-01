import "server-only";
import { type CourseLevel, type TransactionClient, db, matching, sql, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCurriculumCacheTag } from "../../cache/tags";
import { countCourseStart, loadBeginnerChapters } from "../../language/aims/course-start";
import { AIM_BANDS } from "../../language/aims/language-bands";

const POSITION_OFFSET = 1_000_000;

/** Learners' plans start on a band's first chapter, so no move goes before it. */
type ChapterMove = { afterChapterId: string; chapterId: string };

function orderWithMoves({
  current,
  moves,
}: {
  current: readonly string[];
  moves: readonly ChapterMove[];
}): string[] {
  const moved = new Set(moves.map((move) => move.chapterId));
  const rest = current.filter((chapterId) => !moved.has(chapterId));

  const following = (afterChapterId: string) =>
    moves.filter((move) => move.afterChapterId === afterChapterId).map((move) => move.chapterId);

  const placed = rest.flatMap((chapterId) => [chapterId, ...following(chapterId)]);

  return [
    ...placed,
    ...current.filter((chapterId) => moved.has(chapterId) && !placed.includes(chapterId)),
  ];
}

/**
 * A learner past A1 starts inside the beginner chapters, so a new chapter keeps to its own side of
 * that place, or they'd pass over what a goal just asked for, or start on what they can already do.
 * It never takes the place itself, which would move everyone's start.
 */
async function keepSides({
  client,
  courseId,
  moves,
}: {
  client: TransactionClient;
  courseId: string;
  moves: readonly ChapterMove[];
}): Promise<ChapterMove[]> {
  const chapters = await loadBeginnerChapters({ client, courseId });
  const levels = new Map(chapters.map((chapter) => [chapter.chapterId, chapter.levels]));
  const moved = new Set(moves.map((move) => move.chapterId));
  const rest = chapters.filter(({ chapterId }) => !moved.has(chapterId));
  const start = countCourseStart(rest);

  if (start === null) {
    return [...moves];
  }

  return moves.map((move) => {
    const own = new Set(levels.get(move.chapterId));
    const after = rest.findIndex(({ chapterId }) => chapterId === move.afterChapterId);

    if (own.size !== 1 || after === -1) {
      return move;
    }

    const kept = own.has("A1") ? Math.min(after, start - 1) : Math.max(after, start);

    return {
      ...move,
      afterChapterId: (rest[kept] ?? rest.at(-1))?.chapterId ?? move.afterChapterId,
    };
  });
}

/** Internal: the calling workflow must hold the course's outline claim. */
export async function placeChaptersAfter({
  courseId,
  level,
  moves,
}: {
  courseId: string;
  level: CourseLevel;
  moves: readonly ChapterMove[];
}): Promise<void> {
  const valid = moves.filter((move) => move.afterChapterId !== move.chapterId);

  if (valid.length === 0) {
    return;
  }

  const reordered = await db.transaction(async (tx) => {
    const placements = await tx.query.courseChapters.findMany({
      columns: { chapterId: true },
      orderBy: { position: "asc" },
      where: { courseId, level },
    });

    const current = placements.map((placement) => placement.chapterId);

    const order = orderWithMoves({
      current,
      moves:
        level === AIM_BANDS.A2 ? await keepSides({ client: tx, courseId, moves: valid }) : valid,
    });

    const moved = order.filter((chapterId, index) => current[index] !== chapterId);

    if (moved.length === 0) {
      return false;
    }

    await tx
      .update(tables.courseChapters)
      .set({ position: sql`${tables.courseChapters.position} + ${POSITION_OFFSET}` })
      .where(matching.courseChapters({ courseId, level }));

    await tx.execute(sql`
      UPDATE course_chapters AS placement SET position = (ordered.position - 1)::int
      FROM unnest(${sql.param(order)}::uuid[]) WITH ORDINALITY AS ordered(chapter_id, position)
      WHERE placement.course_id = ${courseId}::uuid AND placement.chapter_id = ordered.chapter_id
    `);

    return true;
  });

  if (reordered) {
    revalidateCourseContent([getCourseCurriculumCacheTag(courseId)]);
  }
}
