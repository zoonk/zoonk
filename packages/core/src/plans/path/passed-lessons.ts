import { type ChapterMove } from "./plan-state";
import { type PlannerLesson, getLessonKey } from "./plan-units";

/**
 * A course's lessons on each side of the learner's start. One from a chapter before it is theirs to
 * study only when they brought that chapter back, or want its topic (`wantedSkillIds`) and no chapter
 * ahead teaches it.
 */
export function splitAtStart({
  lessons,
  moves,
  passedChapterIds,
  wantedSkillIds,
}: {
  lessons: readonly PlannerLesson[];
  moves: readonly ChapterMove[];
  passedChapterIds: ReadonlySet<string>;
  wantedSkillIds: ReadonlySet<string>;
}): { ahead: PlannerLesson[]; passed: PlannerLesson[] } {
  const isBefore = ({ chapterId }: PlannerLesson) => passedChapterIds.has(chapterId ?? "");

  const taughtAhead = new Set(
    lessons.filter((lesson) => !isBefore(lesson)).flatMap((lesson) => lesson.skillIds),
  );

  const wanted = new Set(
    [
      ...wantedSkillIds,
      ...moves.flatMap((move) => (move.chapterId || move.to === "out" ? [] : move.skillIds)),
    ].filter((id) => !taughtAhead.has(id)),
  );

  const asked = new Map(
    moves.flatMap(({ chapterId, to }) => (chapterId ? [[chapterId, to] as const] : [])),
  );

  const isPassed = (lesson: PlannerLesson) => {
    const to = asked.get(lesson.chapterId ?? "");
    return isBefore(lesson) && (to ? to === "out" : !lesson.skillIds.some((id) => wanted.has(id)));
  };

  return {
    ahead: lessons.filter((lesson) => !isPassed(lesson)),
    passed: lessons.filter((lesson) => isPassed(lesson)),
  };
}

/** By lesson key, its place in the course: only from the learner's start on. */
export function listCoursePlaces({
  lessons,
  passedChapterIds,
}: {
  /** In course order. */
  lessons: readonly PlannerLesson[];
  passedChapterIds: ReadonlySet<string>;
}): Map<string, number> {
  return new Map(
    lessons.flatMap(({ chapterId, lessonId }, index) =>
      chapterId && !passedChapterIds.has(chapterId)
        ? [[getLessonKey(lessonId), index] as const]
        : [],
    ),
  );
}
