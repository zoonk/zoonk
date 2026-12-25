import { addLessonRedos } from "../_utils/lesson-redos";
import { type DeepenTopicOperation } from "../deepen-operation-contract";
import { type PlanGraph, type PlanSettings, type PlanState } from "./plan-state";
import { type QueueUnit, buildLessonUnits, getSkillKey } from "./plan-units";

function addDeepeningUnits({
  graph,
  settings,
  units,
}: {
  graph: PlanGraph;
  settings: PlanSettings;
  units: QueueUnit[];
}): QueueUnit[] {
  if (!settings.deepenings?.length) {
    return units;
  }

  const placeholders = new Set(
    units.filter((unit) => unit.lessonId === null).map((unit) => unit.skillId),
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
        chapterId: null,
        key: getSkillKey(skill.skillId),
        lessonId: null,
        lessons: 1,
        round: skill.round,
        skillId: skill.skillId,
        title: skill.name,
      },
    ];
  });

  return [...units, ...waiting];
}

export function buildDeepeningLessonUnits(
  input: Parameters<typeof buildLessonUnits>[0] & { graph: PlanGraph; settings: PlanSettings },
): QueueUnit[] {
  return addDeepeningUnits({ ...input, units: buildLessonUnits(input) });
}

export function applyDeepening({
  operation,
  state,
}: {
  operation: DeepenTopicOperation;
  state: PlanState;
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
