import { addLessonRedos } from "../_utils/lesson-redos";
import { type DeepenTopicOperation } from "../deepen-operation-contract";
import { getSkillArea } from "./graph-areas";
import { type PlanGraph, type PlanSettings, type PlanState } from "./plan-state";
import {
  DEFAULT_LESSON_MINUTES,
  type QueueUnit,
  buildLessonUnits,
  getSkillKey,
} from "./plan-units";

function markDeepeningUnits({
  deepeningKeep,
  graph,
  paceFactor,
  settings,
  units,
}: {
  deepeningKeep?: ReadonlySet<string>;
  graph: PlanGraph;
  paceFactor: number;
  settings: PlanSettings;
  units: QueueUnit[];
}): QueueUnit[] {
  if (!settings.deepenings?.length) {
    return units;
  }

  const pinned = new Set(settings.deepenings.flatMap((entry) => entry.lessonIds));
  const donors = new Set(settings.deepenings.flatMap((entry) => entry.donorLessonIds));

  const kept = units.filter((unit) => {
    if (unit.kind !== "lesson") {
      return true;
    }

    if (unit.lessonId && (pinned.has(unit.lessonId) || donors.has(unit.lessonId))) {
      return !donors.has(unit.lessonId);
    }

    return deepeningKeep?.has(unit.key) ?? true;
  });

  const placeholders = new Set(
    kept.filter((unit) => unit.lessonId === null).map((unit) => unit.skillId),
  );

  const skills = new Map(graph.skills.map((skill) => [skill.skillId, skill]));

  const writing = new Set(
    settings.deepenings.filter((entry) => entry.write).map((entry) => entry.skillId),
  );

  const waiting = [...writing].flatMap((id): QueueUnit[] => {
    const skill = skills.get(id);

    if (!skill || placeholders.has(id)) {
      return [];
    }

    return [
      {
        announced: true,
        area: getSkillArea({ graph, skill }),
        chapterId: null,
        key: getSkillKey(skill.skillId),
        kind: "lesson",
        lessonId: null,
        lessons: 1,
        minutes: DEFAULT_LESSON_MINUTES * paceFactor,
        phase: skill.phase,
        skillId: skill.skillId,
        title: skill.name,
      },
    ];
  });

  return [
    ...kept.map((unit) =>
      unit.lessonId && pinned.has(unit.lessonId) ? { ...unit, announced: true } : unit,
    ),
    ...waiting,
  ];
}
export function buildDeepeningLessonUnits(
  input: Parameters<typeof buildLessonUnits>[0] & {
    deepeningKeep?: ReadonlySet<string>;
    graph: PlanGraph;
    settings: PlanSettings;
  },
): QueueUnit[] {
  return markDeepeningUnits({ ...input, units: buildLessonUnits(input) });
}

export function applyDeepening({
  operation,
  state,
  today,
}: {
  operation: DeepenTopicOperation;
  state: PlanState;
  today: string;
}) {
  if (!state.graph.skills.some((skill) => skill.skillId === operation.skillId)) {
    return { error: "unknownArea" as const };
  }

  const existing = state.settings.deepenings ?? [];

  if (existing.some((entry) => entry.id === operation.requestId)) {
    return { state };
  }

  const settings = operation.redo
    ? addLessonRedos(state.settings, [
        {
          changeId: operation.requestId,
          from: operation.redo.from < today ? today : operation.redo.from,
          id: operation.requestId,
          lessonId: operation.anchorLessonId,
          minutes: operation.redo.minutes,
        },
      ])
    : state.settings;

  return {
    state: {
      ...state,
      settings: {
        ...settings,
        deepenings: [
          ...existing,
          {
            anchorLessonId: operation.anchorLessonId,
            donorLessonIds: [],
            id: operation.requestId,
            lessonIds: operation.lessonIds,
            objective: operation.objective,
            skillId: operation.skillId,
            write: operation.write > 0,
          },
        ],
      },
    },
  };
}
