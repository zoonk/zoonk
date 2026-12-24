import "server-only";
import { type CourseLevel, executeSql, prisma, sql } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCurriculumCacheTag } from "../../cache/tags";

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

  const reordered = await prisma.transaction(async (tx) => {
    const placements = await tx.orm.public.CourseChapter.where({ courseId, level })
      .orderBy((row) => row.position.asc())
      .select("chapterId")
      .all();

    const current = placements.map((placement) => placement.chapterId);
    const order = orderWithMoves({ current, moves: valid });
    const moved = order.filter((chapterId, index) => current[index] !== chapterId);

    if (moved.length === 0) {
      return false;
    }

    await tx.orm.public.CourseChapter.where({ courseId, level }).updateAndCount(
      (entry, { fns }) => ({ position: fns.add(entry.position, POSITION_OFFSET) }),
    );

    await executeSql(
      sql`
      UPDATE course_chapters AS placement SET position = (ordered.position - 1)::int
      FROM unnest(${order}::uuid[]) WITH ORDINALITY AS ordered(chapter_id, position)
      WHERE placement.course_id = ${courseId}::uuid AND placement.chapter_id = ordered.chapter_id
    `,
      tx,
    );

    return true;
  });

  if (reordered) {
    revalidateCourseContent([getCourseCurriculumCacheTag(courseId)]);
  }
}
