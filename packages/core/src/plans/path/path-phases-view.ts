import { type GoalKind } from "@zoonk/db";
import { type PlanPathFields } from "../plan-path-view-contract";
import { type PlanUnitCallView } from "../plan-view-contract";
import { type BuiltPathItem } from "./build-path";
import {
  findOpenSetLesson,
  getPathPhaseStates,
  isPathLesson,
  isPathLessonFinished,
} from "./path-progress";

type Phase = PlanPathFields["phases"][number];
type Chapter = Phase["chapters"][number];
type Call = Omit<PlanUnitCallView, "locked">;

function countPathLessons(items: readonly BuiltPathItem[]) {
  return items.reduce(
    (counts, item) => {
      const count = item.lessons ?? 1;

      return {
        known: counts.known + (item.status === "testedOut" ? count : 0),
        studied: counts.studied + (item.status === "done" ? count : 0),
        total: counts.total + count,
      };
    },
    { known: 0, studied: 0, total: 0 },
  );
}

function toCall(view: Call | undefined, locked: boolean): Chapter["unitCall"] {
  return view
    ? {
        block: view.block ?? null,
        characterName: view.characterName ?? null,
        locked,
        minutes: view.minutes,
        planItemId: view.planItemId,
        scenarioTitle: view.scenarioTitle ?? null,
        state: view.state,
      }
    : null;
}

function groupChapters({
  calls,
  chapterTitles,
  items,
  locked,
  next,
  phase,
}: {
  calls: ReadonlyMap<string, Call>;
  chapterTitles: ReadonlyMap<string, string>;
  items: readonly BuiltPathItem[];
  locked: boolean;
  /** The lesson the learner studies next, when it's in this phase. */
  next: BuiltPathItem | undefined;
  phase: number;
}): Chapter[] {
  const groups = Map.groupBy(items, (item) => item.chapterId ?? item.skillId ?? item.key);

  return [...groups.values()].flatMap((lessons): Chapter[] => {
    const first = lessons[0];

    if (!first) {
      return [];
    }

    const { chapterId, skillId } = first;
    const numbers = countPathLessons(lessons);
    const finished = numbers.known + numbers.studied;
    const current = next ? lessons.includes(next) : false;
    const writing = lessons.some((item) => !item.lessonId && item.status === "todo");
    const far = writing && !current;
    const inactiveState = finished === numbers.total ? "done" : "upcoming";

    return [
      {
        cells: current
          ? lessons.flatMap((item) =>
              Array.from({ length: item.lessons ?? 1 }, (_, index) => {
                if (item.status === "testedOut") {
                  return "known" as const;
                }

                if (item.status === "done") {
                  return "done" as const;
                }

                return item === next && index === 0 ? ("next" as const) : ("todo" as const);
              }),
            )
          : null,
        chapterId,
        deeper: false,
        far,
        lessonsDone: finished,
        lessonsTotal: numbers.total,
        skillId: far ? skillId : null,
        skills: !chapterId && numbers.known === numbers.total ? [first.title] : [],
        state: current ? "current" : inactiveState,
        testedOut: numbers.known === numbers.total,
        title: chapterTitles.get(chapterId ?? "") ?? first.title,
        unitCall: toCall(calls.get(`${phase}:${chapterId}`), locked),
        writing,
      },
    ];
  });
}

export function pathPhasesView({
  calls,
  chapterTitles,
  goalKind,
  items,
  locked,
  openSetKey,
  phaseChallengesRequired,
  phases,
}: {
  calls: ReadonlyMap<string, Call>;
  chapterTitles: ReadonlyMap<string, string>;
  goalKind: GoalKind;
  items: readonly BuiltPathItem[];
  locked: boolean;
  /** The key of the open set's next lesson, whose chapter is the current one. */
  openSetKey: string | null;
  phaseChallengesRequired: boolean;
  phases: readonly { milestone: string | null; name: string }[];
}) {
  const lessons = items.filter((item) => isPathLesson(item));
  const numbers = countPathLessons(lessons);

  const { current, states } = getPathPhaseStates({
    items,
    openSetKey,
    phaseChallengesRequired,
    phases: phases.length,
  });

  const next =
    findOpenSetLesson({ items, openSetKey }) ??
    lessons.find((item) => item.phase === current && !isPathLessonFinished(item));

  const bosses = new Map(
    items.filter((item) => item.kind === "boss").map((item) => [item.phase, item]),
  );

  const remaining = [...bosses.values()].filter((item) => !isPathLessonFinished(item));

  const views = phases.map((phase, index): Phase => {
    const teaching = lessons.filter((item) => item.phase === index);
    const counts = countPathLessons(teaching);
    const lessonsDone = counts.studied + counts.known;
    const boss = bosses.get(index);

    return {
      chapters: groupChapters({
        calls,
        chapterTitles,
        items: teaching,
        locked,
        next: next?.phase === index ? next : undefined,
        phase: index,
      }),
      checkpoint: boss
        ? {
            locked,
            planItemId: boss.id,
            startable: !isPathLessonFinished(boss) && lessonsDone === counts.total,
            state: isPathLessonFinished(boss) ? "done" : "upcoming",
          }
        : null,
      index,
      kind: "learn",
      lessonShare: numbers.total > 0 ? counts.total / numbers.total : 0,
      lessonsDone,
      lessonsTotal: counts.total,
      milestone: phase.milestone,
      name: goalKind === "exam" ? null : phase.name,
      state: states[index] ?? "upcoming",
    };
  });

  const challengesLeft =
    phaseChallengesRequired && numbers.known + numbers.studied === numbers.total
      ? remaining.length
      : 0;

  return { challengesLeft, currentPhase: current, numbers, phases: views };
}
