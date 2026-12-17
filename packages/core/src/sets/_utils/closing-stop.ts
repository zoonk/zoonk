import { type PathItem } from "../../plans/path/path-items";
import { type PracticeAmount } from "../../plans/path/plan-state";
import { type SetCut, isLearnItem } from "./cut-set";

/** Every third set the learner studies ends with the Trickster's short fight in the practice's place. */
const TRICKSTER_EVERY = 3;

export type ClosingStop =
  | { kind: "practice" | "trickster" }
  /** The path's own event: a phase's challenge, or the call that ends a language unit. */
  | { event: PathItem; kind: "phaseEvent" };

function hasLessonsLeft({
  cut,
  isSame,
  items,
}: {
  cut: SetCut;
  isSame: (item: PathItem) => boolean;
  items: readonly PathItem[];
}): boolean {
  const taken = new Set(cut.lessons.map((lesson) => lesson.key));

  return items.some(
    (item) => isLearnItem(item) && item.status === "todo" && isSame(item) && !taken.has(item.key),
  );
}

/**
 * The event the set ends on: its phase's challenge when it holds the last lessons the phase has
 * left, else its unit's call when it holds the last lessons of a language unit that has one.
 */
function findEvent({ cut, items }: { cut: SetCut; items: readonly PathItem[] }): PathItem | null {
  const endsPhase = !hasLessonsLeft({ cut, isSame: (item) => item.phase === cut.phase, items });

  const boss = endsPhase
    ? items.find(
        (item) => item.kind === "boss" && item.phase === cut.phase && item.status === "todo",
      )
    : undefined;

  if (boss) {
    return boss;
  }

  // A set can reach into the next unit's lessons, so the unit it ends is any of the ones it holds.
  const units = new Set(cut.lessons.flatMap((lesson) => lesson.chapterId ?? []));

  const call = items.find(
    (item) =>
      item.kind === "checkpoint" &&
      item.status === "todo" &&
      item.chapterId !== null &&
      units.has(item.chapterId) &&
      !hasLessonsLeft({ cut, isSame: (other) => other.chapterId === item.chapterId, items }),
  );

  return call ?? null;
}

/**
 * What closes a set of lessons. The first set of a goal nobody has studied closes with nothing, so
 * a new learner meets only lessons. `number` counts the goal's lesson sets from 1, and `studiedSets` the ones before
 * this one in which the learner studied a lesson: a set they skipped whole brings no fight closer.
 * The learner's `practice` takes the practice and the short fight away (`off`) or keeps them on
 * every second set (`less`); a phase's event always closes its set, since the goal needs it.
 */
export function getClosingStop({
  cut,
  items,
  number,
  phaseChallengesRequired,
  practice,
  studiedSets = number - 1,
}: {
  cut: SetCut;
  items: readonly PathItem[];
  number: number;
  /** False where the path's events need a plan the learner doesn't have. */
  phaseChallengesRequired: boolean;
  practice: PracticeAmount;
  studiedSets?: number;
}): ClosingStop | null {
  // A goal that already has studied lessons, such as one whose plan was laid out on dates before,
  // isn't meeting its first lessons: its first set closes like any other.
  const isNew = !items.some((item) => isLearnItem(item) && item.status === "done");

  if (number <= 1 && isNew) {
    return null;
  }

  const event = phaseChallengesRequired ? findEvent({ cut, items }) : null;

  if (event) {
    return { event, kind: "phaseEvent" };
  }

  if (practice === "off" || (practice === "less" && (studiedSets + 1) % 2 !== 0)) {
    return null;
  }

  return { kind: (studiedSets + 1) % TRICKSTER_EVERY === 0 ? "trickster" : "practice" };
}
