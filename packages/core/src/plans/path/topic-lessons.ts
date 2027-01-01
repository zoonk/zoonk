import { ONE_VISIT_LESSONS } from "./exam-visits";
import { type ExistingPlanItem } from "./plan-items";
import { type PlanGraph, type PlanSettings } from "./plan-state";
import { type PlannerLesson, assignLessonSkills } from "./plan-units";
import { listSituations } from "./situations";

/** Each skill's lessons, the ones it needs most first (`Skill.lessonOrder`). */
export type SkillLessonOrders = ReadonlyMap<string, readonly string[]>;

/**
 * A topic a lesson or two over its size keeps them all: the size is an estimate, and dropping one
 * would only leave a hole in a chapter.
 */
const SPARE_LESSONS = 2;

/**
 * A language situation is always counted, so each lesson stays with the one it was settled under;
 * its chapter still keeps a lesson or two over its size (`countKept`).
 */
export function getSpareLessons(goal: { kind: string }): number {
  return goal.kind === "language" ? 0 : SPARE_LESSONS;
}

/** The lessons the learner asked to go deeper with, which come on top of a topic's size. */
export function listDeeperLessons({ deepenings }: Pick<PlanSettings, "deepenings">): Set<string> {
  return new Set((deepenings ?? []).flatMap((deepening) => deepening.lessonIds));
}

function compareCourseOrder(a: PlannerLesson, b: PlannerLesson): number {
  return (
    (a.courseOrder?.round ?? 0) - (b.courseOrder?.round ?? 0) ||
    (a.courseOrder?.position ?? 0) - (b.courseOrder?.position ?? 0)
  );
}

/** A lesson or two over a topic's size would only leave a hole in its chapter. */
function countKept({ lessons, written }: { lessons: number; written: number }): number {
  return written <= lessons + SPARE_LESSONS ? Math.max(lessons, written) : lessons;
}

function listCountedSkills({
  assigned,
  graph,
  spare,
}: {
  assigned: ReadonlyMap<string, string>;
  graph: PlanGraph;
  spare: number;
}) {
  const written = Map.groupBy(assigned.values(), (skillId) => skillId);

  return graph.skills.filter(
    (skill) =>
      !skill.outlined &&
      (spare === 0 || (written.get(skill.skillId)?.length ?? 0) > skill.lessons + spare),
  );
}

/**
 * The topics whose lessons need an order, each with all the ones the path could give it: the topics
 * a plan cuts, and the ones an exam opens next with only a few of theirs (`opening`).
 */
export function listTopicsToOrder<Lesson extends PlannerLesson>({
  graph,
  lessons,
  opening,
}: {
  graph: PlanGraph;
  lessons: readonly Lesson[];
  opening: ReadonlySet<string>;
}) {
  const assigned = assignLessonSkills({ lessons, skills: graph.skills });
  const written = Map.groupBy(lessons, (lesson) => assigned.get(lesson.lessonId));
  const cut = new Set(listCountedSkills({ assigned, graph, spare: SPARE_LESSONS }));

  return graph.skills.flatMap((skill) => {
    const own = written.get(skill.skillId) ?? [];
    const isSplit = opening.has(skill.skillId) && own.length > ONE_VISIT_LESSONS;
    return cut.has(skill) || isSplit ? [{ lessons: own, skill }] : [];
  });
}

/**
 * A topic's chapters are shared by every learner of the course and can hold more lessons than this
 * plan sizes it to: a whole unit of a course, or chapters written for another plan. The plan takes
 * the lessons the learner finished or skipped and the one it starts with, then the topic's lessons
 * in the order it needs them (`orders`), or in course order while nobody has ordered them, up to
 * its size, plus every lesson they asked to go deeper with. A lesson two topics share counts for
 * the one the path assigns it to and is narrowed to it, so the path's own assignment of what's left
 * can't move it; a settled one counts for the topic the learner settled it under, even once it's
 * linked elsewhere, or another topic's credit would leave its own a lesson short. A situation with
 * any lesson left stays whole. A topic a course outlines is its chapter, so it stays whole too, and
 * so does every chapter from a language learner's start on (`whole`).
 */
export function keepTopicLessons<Lesson extends PlannerLesson>({
  graph,
  items,
  lessons,
  orders = new Map(),
  settings,
  spare = 0,
  startLessonId,
  whole = false,
}: {
  graph: PlanGraph;
  items: readonly Pick<ExistingPlanItem, "lessonId" | "skillId" | "status">[];
  lessons: readonly Lesson[];
  orders?: SkillLessonOrders;
  settings: Pick<PlanSettings, "deepenings">;
  /** How far over its size a topic may run before the plan cuts it to its size. */
  spare?: number;
  startLessonId?: string | null;
  whole?: boolean;
}): Lesson[] {
  const settledUnder = new Map(
    items.flatMap((item) =>
      item.status !== "todo" && item.lessonId ? [[item.lessonId, item.skillId] as const] : [],
    ),
  );

  const planned = new Set(graph.skills.map((skill) => skill.skillId));

  const pinned = lessons.map((lesson) => {
    const skillId = settledUnder.get(lesson.lessonId);
    return skillId && planned.has(skillId) ? { ...lesson, skillIds: [skillId] } : lesson;
  });

  const deeper = listDeeperLessons(settings);
  const assigned = assignLessonSkills({ lessons: pinned, skills: graph.skills });
  const counted = listCountedSkills({ assigned, graph, spare });

  if (counted.length === 0) {
    return [...lessons];
  }

  const written = Map.groupBy(
    pinned.filter((lesson) => !lesson.reading && !deeper.has(lesson.lessonId)),
    (lesson) => assigned.get(lesson.lessonId),
  );

  const room = new Map(
    counted.map(({ lessons: size, skillId }) => [
      skillId,
      whole ? Infinity : countKept({ lessons: size, written: written.get(skillId)?.length ?? 0 }),
    ]),
  );

  const places = new Map(
    counted.map(({ skillId }) => [
      skillId,
      new Map(orders.get(skillId)?.map((lessonId, index) => [lessonId, index])),
    ]),
  );

  const isKept = ({ lessonId }: PlannerLesson) =>
    settledUnder.has(lessonId) || lessonId === startLessonId;

  const placeOf = ({ lessonId }: PlannerLesson) =>
    places.get(assigned.get(lessonId) ?? "")?.get(lessonId) ?? Number.MAX_SAFE_INTEGER;

  const over = new Set(
    pinned
      .toSorted(
        (a, b) =>
          Number(isKept(b)) - Number(isKept(a)) ||
          placeOf(a) - placeOf(b) ||
          compareCourseOrder(a, b),
      )
      .flatMap((lesson) => {
        const skillId = assigned.get(lesson.lessonId) ?? "";
        const left = room.get(skillId);

        if (left === undefined || lesson.reading || deeper.has(lesson.lessonId)) {
          return [];
        }

        room.set(skillId, left - 1);
        return left > 0 || isKept(lesson) ? [] : [lesson.lessonId];
      }),
  );

  const keptChapters = new Set(
    pinned.flatMap(({ chapterId, lessonId, reading }) =>
      reading || over.has(lessonId) ? [] : [chapterId ?? ""],
    ),
  );

  const keptSituations = listSituations(pinned).intersection(keptChapters);

  return pinned.flatMap((lesson) => {
    const skillId = assigned.get(lesson.lessonId);

    if (over.has(lesson.lessonId) && !keptSituations.has(lesson.chapterId ?? "")) {
      return [];
    }

    if (!skillId) {
      return [lesson];
    }

    const others = room.has(skillId) ? [] : lesson.skillIds.filter((each) => !room.has(each));
    return [{ ...lesson, skillIds: [...new Set([skillId, ...others])] }];
  });
}
