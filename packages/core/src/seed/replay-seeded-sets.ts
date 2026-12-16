import { type PracticeAmount } from "../plans/path/plan-state";
import { type GoalSetStop } from "@zoonk/db";
import { type PathItem } from "../plans/path/path-items";
import { isLearnItem } from "../sets/_utils/cut-set";
import {
  type LongTaskFacts,
  type PlannedSet,
  type PlannedStop,
  planNextSet,
} from "../sets/_utils/planned-set";

const SET_GAP_MS = 1;

/** Far more sets than any persona's history holds, so a replay that can't move on still ends. */
const MAX_SETS = 400;

export type SeededStop = PlannedStop & { finishedAt: Date | null; status: GoalSetStop["status"] };

export type SeededSet = Omit<PlannedSet, "stops"> & {
  finishedAt: Date | null;
  openedAt: Date;
  stops: SeededStop[];
};

type SeededHistory = {
  /** When the persona finished each lesson or challenge of the path, by its key. */
  doneAt: ReadonlyMap<string, Date>;
  /** When each of the persona's mocks was finished, oldest first. */
  mocks: readonly Date[];
};

type Replay = {
  facts: {
    longTask: LongTaskFacts | null;
    phaseChallengesRequired: boolean;
    practice: PracticeAmount;
    prerequisites: ReadonlyMap<string, readonly string[]>;
  };
  history: SeededHistory;
  now: Date;
};

type Progress = {
  items: readonly PathItem[];
  mocks: readonly Date[];
  /** Lessons the persona went past without studying, kept out of the sets it studied through. */
  passed: ReadonlySet<string>;
  sets: readonly SeededSet[];
};

/** A lesson of the persona's history that no replayed set holds yet. */
function isHistoryLeft({ history, item }: { history: SeededHistory; item: PathItem }): boolean {
  return item.status === "todo" && isLearnItem(item) && history.doneAt.has(item.key);
}

function isStudied(set: SeededSet): boolean {
  return set.stops.some((stop) => stop.kind === "lesson" && stop.status === "done");
}

/** A stop as the persona's history left it; `ahead` says the persona studied past this set. */
function settleStop({
  ahead,
  history,
  lessonsDone,
  mock,
  stop,
}: {
  ahead: boolean;
  history: SeededHistory;
  lessonsDone: Date | null;
  mock: Date | undefined;
  stop: PlannedStop;
}): SeededStop {
  const passed = { ...stop, finishedAt: null, status: ahead ? "skipped" : "todo" } as const;

  if (stop.kind === "lesson" || stop.kind === "phaseEvent") {
    const finishedAt = history.doneAt.get(stop.key);
    return finishedAt ? { ...stop, finishedAt, status: "done" } : passed;
  }

  if (stop.kind === "mock") {
    return mock ? { ...stop, finishedAt: mock, status: "done" } : passed;
  }

  // The practice or short fight that closes a set the persona studied whole and moved on from.
  if ((stop.kind === "practice" || stop.kind === "trickster") && lessonsDone && ahead) {
    return { ...stop, finishedAt: lessonsDone, status: "done" };
  }

  return passed;
}

function settleSet({
  ahead,
  history,
  mock,
  now,
  opened,
  planned,
}: {
  ahead: boolean;
  history: SeededHistory;
  mock: Date | undefined;
  now: Date;
  opened: Date | null;
  planned: PlannedSet;
}): SeededSet {
  const lessons = planned.stops.filter((stop) => stop.kind === "lesson");
  const times = lessons.flatMap((stop) => history.doneAt.get(stop.key) ?? []);

  const lessonsDone =
    lessons.length > 0 && times.length === lessons.length
      ? new Date(Math.max(...times.map((time) => time.getTime())))
      : null;

  const stops = planned.stops.map((stop) =>
    settleStop({ ahead, history, lessonsDone, mock, stop }),
  );

  const finishes = stops.flatMap((stop) => stop.finishedAt?.getTime() ?? []);
  const first = finishes.length > 0 ? Math.min(...finishes) : null;
  const openedAt = opened ?? new Date((first ?? now.getTime()) - SET_GAP_MS);
  const isOver = stops.every((stop) => stop.status !== "todo");

  return {
    ...planned,
    finishedAt: isOver ? new Date(Math.max(openedAt.getTime() + SET_GAP_MS, ...finishes)) : null,
    openedAt,
    stops: stops.map((stop) =>
      stop.status === "skipped"
        ? { ...stop, finishedAt: new Date(openedAt.getTime() + SET_GAP_MS) }
        : stop,
    ),
  };
}

function replayFrom({ facts, history, now }: Replay, progress: Progress): SeededSet[] {
  const { mocks, passed, sets } = progress;

  if (sets.length >= MAX_SETS) {
    return [...sets];
  }

  // Once its history is replayed, the persona's next set is cut from the path as it really is.
  const items = progress.items.some((item) => isHistoryLeft({ history, item }))
    ? progress.items
    : progress.items.map((item) =>
        passed.has(item.key) ? { ...item, status: "todo" as const } : item,
      );

  const plan = planNextSet({
    items,
    longTask: facts.longTask,
    phaseChallengesRequired: facts.phaseChallengesRequired,
    practice: facts.practice,
    prerequisites: facts.prerequisites,
    sets: sets.map((set) => ({ ...set, studied: isStudied(set) })),
  });

  if (plan.status !== "set") {
    return [...sets];
  }

  const own = new Set(plan.set.stops.map((stop) => stop.key));

  const ahead = items.some((item) => isHistoryLeft({ history, item }) && !own.has(item.key));

  const last = sets.at(-1);
  const isMock = plan.set.kind === "mock";

  const set = settleSet({
    ahead,
    history,
    mock: isMock ? mocks[0] : undefined,
    now,
    opened: last?.finishedAt ? new Date(last.finishedAt.getTime() + SET_GAP_MS) : null,
    planned: plan.set,
  });

  if (!set.finishedAt) {
    return [...sets, set];
  }

  const statuses = new Map(set.stops.map((stop) => [stop.key, stop.status]));

  return replayFrom(
    { facts, history, now },
    {
      // A challenge the persona went past stays on the real path; here it's only not cut again.
      items: items.map((item) => {
        const status = statuses.get(item.key);
        return status === "done" || status === "skipped" ? { ...item, status } : item;
      }),
      mocks: isMock && mocks.length > 0 ? mocks.slice(1) : mocks,
      passed: ahead ? passed : new Set(),
      sets: [...sets, set],
    },
  );
}

/**
 * The sets a persona's history amounts to, oldest first, worked out with the rules a learner's
 * sets follow: every set it studied through is finished, and the last one is open when the persona
 * stopped inside it.
 */
export function replaySeededSets({
  items,
  ...replay
}: Replay & { items: readonly PathItem[] }): SeededSet[] {
  const { doneAt } = replay.history;
  const lastStudied = items.findLastIndex((item) => isLearnItem(item) && doneAt.has(item.key));

  const passed = new Set(
    items.flatMap((item, index) =>
      index < lastStudied && item.status === "todo" && isLearnItem(item) ? [item.key] : [],
    ),
  );

  return replayFrom(replay, {
    items: items.map((item) => {
      if (doneAt.has(item.key)) {
        return { ...item, status: "todo" as const };
      }

      return passed.has(item.key) ? { ...item, status: "skipped" as const } : item;
    }),
    mocks: replay.history.mocks,
    passed,
    sets: [],
  });
}

/**
 * Ends a persona's history with a mock as its next stop, whatever the mock's own cadence says, so a
 * scenario can open on one. The set the persona was in is closed where it stopped.
 */
export function withMockNext({
  now,
  sets,
}: {
  now: Date;
  sets: readonly SeededSet[];
}): SeededSet[] {
  const open = sets.find((set) => !set.finishedAt);

  if (open?.kind === "mock") {
    return [...sets];
  }

  const closedAt = open && new Date(open.openedAt.getTime() + SET_GAP_MS);

  const past = sets.flatMap((set) => {
    if (set !== open) {
      return [set];
    }

    // A set the persona hadn't started leaves nothing behind.
    return isStudied(set) && closedAt
      ? [
          {
            ...set,
            finishedAt: new Date(
              Math.max(
                closedAt.getTime(),
                ...set.stops.flatMap((stop) => stop.finishedAt?.getTime() ?? []),
              ),
            ),
            stops: set.stops.map((stop) =>
              stop.status === "todo"
                ? { ...stop, finishedAt: closedAt, status: "skipped" as const }
                : stop,
            ),
          },
        ]
      : [];
  });

  const last = past.at(-1);
  const taken = past.flatMap((set) => (set.kind === "mock" ? [set.number] : []));

  const followed = Math.max(
    0,
    ...past.flatMap((set) => (set.kind === "lessons" ? [set.number] : [])),
  );

  return [
    ...past,
    {
      chapterId: null,
      finishedAt: null,
      kind: "mock",
      number: taken.includes(followed) ? Math.max(...taken) + 1 : followed,
      openedAt: last?.finishedAt ? new Date(last.finishedAt.getTime() + SET_GAP_MS) : now,
      phase: last?.phase ?? 0,
      skillId: null,
      stops: [
        {
          finishedAt: null,
          key: "mock",
          kind: "mock",
          lessonId: null,
          planItemId: null,
          status: "todo",
          title: null,
        },
      ],
    },
  ];
}
