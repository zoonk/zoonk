import { type GoalSet, type GoalSetStop } from "@zoonk/db";
import { type PathItem } from "../../plans/path/path-items";
import {
  type MockCadence,
  type PracticeAmount,
  type WrittenCadence,
} from "../../plans/path/plan-state";
import { getClosingStop } from "./closing-stop";
import { cutSet, isLearnItem } from "./cut-set";
import { type LongTask, NO_MOCK_DAYS, getDueLongTask } from "./due-long-task";

export type PlannedStop = {
  /** The path item's key for a lesson or a phase's challenge; its kind for any other stop. */
  key: string;
  kind: GoalSetStop["kind"];
  lessonId: string | null;
  planItemId: string | null;
  status?: GoalSetStop["status"];
  title: string | null;
};

/** A set worked out from the path, as it will be saved when a learner's request opens it. */
export type PlannedSet = Pick<GoalSet, "chapterId" | "kind" | "number" | "phase" | "skillId"> & {
  stops: PlannedStop[];
};

export type SetPlan =
  | { set: PlannedSet; status: "set" }
  /** Lessons are left and the next ones aren't outlined. */
  | { status: "preparing" }
  | { status: "finished" };

export type SetHistory = readonly (Pick<GoalSet, "finishedAt" | "kind" | "number" | "openedAt"> & {
  /** The learner studied a lesson in it. A set skipped whole brings no fight or long task closer. */
  studied: boolean;
})[];

const LONG_TASK_KINDS: Record<LongTask, GoalSet["kind"]> = {
  essay: "essay",
  mock: "mock",
  test: "test",
};

function toLessonStop(item: PathItem): PlannedStop {
  return {
    key: item.key,
    kind: "lesson",
    lessonId: item.lessonId,
    planItemId: item.id,
    title: item.title,
  };
}

function toEventStop(event: PathItem): PlannedStop {
  return { key: event.key, kind: "phaseEvent", lessonId: null, planItemId: event.id, title: null };
}

function toKindStop(kind: Exclude<GoalSetStop["kind"], "lesson" | "phaseEvent">): PlannedStop {
  return { key: kind, kind, lessonId: null, planItemId: null, title: null };
}

function countLessonSets(sets: SetHistory): number {
  return Math.max(0, ...sets.flatMap((set) => (set.kind === "lessons" ? [set.number] : [])));
}

/** How many sets of lessons the learner studied, up to the one numbered `through`. */
export function countStudiedSets(sets: SetHistory, through = Infinity): number {
  return sets.filter((set) => set.kind === "lessons" && set.studied && set.number <= through)
    .length;
}

export type LongTaskFacts = {
  /** Whole days until the goal's exam; null with no date. */
  daysToExam: number | null;
  /** Null for a goal that practises no written answer. */
  essayCadence: WrittenCadence | null;
  deferredAfter?: number;
  /**
   * The learner dated a mock of their own: until it's taken or skipped, no automatic mock, essay or
   * test comes before it.
   */
  heldForTurn: boolean;
  mockCadence: MockCadence;
  mocksAllowed: boolean;
  /** Sittings of the mocks the learner dated, which count as mocks the goal had. */
  turnSittings: readonly { afterSets: number; openedAt: Date }[];
  /** The instant the learner's current calendar week began, Monday first. */
  weekStart: Date;
};

function getHistory({
  kinds,
  sets,
  weekStart,
}: {
  kinds: readonly GoalSet["kind"][];
  sets: SetHistory;
  weekStart: Date;
}) {
  const opened = sets.filter((set) => kinds.includes(set.kind));

  // A long task carries the number of the lesson set it follows.
  const lastFollowed = Math.max(...opened.map((set) => set.number));

  return {
    lastAfterSets: opened.length > 0 ? countStudiedSets(sets, lastFollowed) : null,
    openedThisWeek: opened.some((set) => set.openedAt.getTime() >= weekStart.getTime()),
  };
}

function withTurnSittings({
  history,
  sittings,
  weekStart,
}: {
  history: ReturnType<typeof getHistory>;
  sittings: LongTaskFacts["turnSittings"];
  weekStart: Date;
}): ReturnType<typeof getHistory> {
  const last = Math.max(
    history.lastAfterSets ?? -1,
    ...sittings.map((sitting) => sitting.afterSets),
  );

  return {
    lastAfterSets: last === -1 ? null : last,
    openedThisWeek:
      history.openedThisWeek ||
      sittings.some((sitting) => sitting.openedAt.getTime() >= weekStart.getTime()),
  };
}

/** A long task comes only between two sets of lessons, never first and never two in a row. */
export function getLongTask({
  facts,
  sets,
}: {
  facts: LongTaskFacts | null;
  sets: SetHistory;
}): LongTask | null {
  const last = sets.toSorted((a, b) => a.openedAt.getTime() - b.openedAt.getTime()).at(-1);

  if (!facts || last?.kind !== "lessons" || facts.heldForTurn) {
    return null;
  }

  if (
    facts.deferredAfter === last.number &&
    facts.mocksAllowed &&
    facts.mockCadence !== "off" &&
    (facts.daysToExam === null || facts.daysToExam > NO_MOCK_DAYS)
  ) {
    return "mock";
  }

  if (!last.studied) {
    return null;
  }

  const { weekStart } = facts;

  return getDueLongTask({
    daysToExam: facts.daysToExam,
    essayCadence: facts.essayCadence,
    essays: getHistory({ kinds: ["essay"], sets, weekStart }),
    finishedLessonSets: countStudiedSets(sets),
    mockCadence: facts.mockCadence,
    mocks: withTurnSittings({
      history: getHistory({ kinds: ["mock", "test"], sets, weekStart }),
      sittings: facts.turnSittings,
      weekStart,
    }),
    mocksAllowed: facts.mocksAllowed,
  });
}

/**
 * A set of challenges the goal needs won to finish, which no skip takes away. A goal that stopped
 * needing them, such as a language goal whose Plus ended, can skip a set it opened while it did.
 */
export function isRequiredSet({
  phaseChallengesRequired,
  stops,
}: {
  phaseChallengesRequired: boolean;
  stops: readonly Pick<PlannedStop, "kind">[];
}): boolean {
  return phaseChallengesRequired && stops.every((stop) => stop.kind === "phaseEvent");
}

/** The challenges a goal still needs won once its lessons are over, as one last set. */
function planChallengesLeft({
  items,
  number,
}: {
  items: readonly PathItem[];
  number: number;
}): PlannedSet | null {
  const bosses = items.filter((item) => item.kind === "boss" && item.status === "todo");
  const [first] = bosses;

  return first
    ? {
        chapterId: null,
        kind: "lessons",
        number,
        phase: first.phase,
        skillId: null,
        stops: bosses.map((boss) => toEventStop(boss)),
      }
    : null;
}

/**
 * The next set's lessons in its order. A lesson 1 finished before any set opens the first set, so
 * its chapter's next lessons come first.
 */
export function cutNextLessons({
  finishedFirstKey,
  items,
  prerequisites,
}: Pick<Parameters<typeof planNextSet>[0], "finishedFirstKey" | "items" | "prerequisites">) {
  if (!finishedFirstKey) {
    return cutSet({ items, prerequisites });
  }

  const started = cutSet({
    items: items.map((item) =>
      item.key === finishedFirstKey ? { ...item, status: "todo" as const } : item,
    ),
    prerequisites,
  });

  const opens =
    started.status === "cut" &&
    started.cut.lessons.some((lesson) => lesson.key !== finishedFirstKey);

  return opens ? started : cutSet({ items, prerequisites });
}

/**
 * The set a goal opens next, from its path and the sets it has had: the long task that's due, else
 * the next lessons and what closes them, else the challenges that are left. Every set in `sets` is
 * finished; a goal with one open has no next set to plan.
 */
export function planNextSet({
  finishedFirstKey,
  items,
  longTask,
  phaseChallengesRequired,
  practice,
  prerequisites,
  sets,
}: {
  finishedFirstKey: string | null;
  items: readonly PathItem[];
  /** Null for a goal that has no long tasks. */
  longTask: LongTaskFacts | null;
  phaseChallengesRequired: boolean;
  /** The practice that closes sets, as the learner's choice holds today. */
  practice: PracticeAmount;
  prerequisites?: ReadonlyMap<string, readonly string[]>;
  sets: SetHistory;
}): SetPlan {
  const lessonSets = countLessonSets(sets);
  const result = cutNextLessons({ finishedFirstKey, items, prerequisites });
  const task = result.status === "noLessons" ? null : getLongTask({ facts: longTask, sets });

  if (task) {
    return {
      set: {
        chapterId: null,
        kind: LONG_TASK_KINDS[task],
        number: lessonSets,
        phase: items.find((item) => isLearnItem(item) && item.status === "todo")?.phase ?? 0,
        skillId: null,
        stops: [toKindStop(task)],
      },
      status: "set",
    };
  }

  if (result.status === "notOutlined") {
    return { status: "preparing" };
  }

  const number = lessonSets + 1;

  if (result.status === "noLessons") {
    const left = phaseChallengesRequired ? planChallengesLeft({ items, number }) : null;
    return left ? { set: left, status: "set" } : { status: "finished" };
  }

  const { cut } = result;

  const closing = getClosingStop({
    cut,
    items,
    number,
    phaseChallengesRequired,
    practice,
    studiedSets: countStudiedSets(sets),
  });

  const closingStops =
    closing?.kind === "phaseEvent"
      ? [toEventStop(closing.event)]
      : (closing && [toKindStop(closing.kind)]) || [];

  return {
    set: {
      chapterId: cut.chapterId,
      kind: "lessons",
      number,
      phase: cut.phase,
      skillId: cut.chapterId ? null : cut.skillId,
      stops: [
        ...cut.lessons.map((lesson) =>
          lesson.key === finishedFirstKey
            ? { ...toLessonStop(lesson), status: "done" as const }
            : toLessonStop(lesson),
        ),
        ...closingStops,
      ],
    },
    status: "set",
  };
}
