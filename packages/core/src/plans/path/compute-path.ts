import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type PlanContext } from "../_utils/plan-context";
import { hashKeyed } from "../_utils/plan-inputs-key";
import { LEARN_KINDS } from "../planner/plan-item-rules";
import { type PlanSettings, type PlanState } from "../planner/plan-state";
import { type BuiltPath, buildPath } from "./build-path";
import { loadPathInputs } from "./load-path-inputs";
import { getItemKey } from "./path-item";

export function hasSavedPath(inputsKey: string | null): boolean {
  return inputsKey?.startsWith("path:") ?? false;
}

export function contentSettings({
  checkpointOverflow: _checkpointOverflow,
  lightWeeks: _lightWeeks,
  mockFunding: _mockFunding,
  mockSchedule: _mockSchedule,
  movedEvents: _movedEvents,
  pace: _pace,
  shortMockMinutes: _shortMockMinutes,
  startDate: _startDate,
  weekdayMinutes: _weekdayMinutes,
  writingSchedule: _writingSchedule,
  ...settings
}: PlanSettings) {
  return settings;
}

type EffectItem = Pick<BuiltPath["items"][number], "key" | "lessons" | "skillId">;

function netPathChange({
  after,
  before,
}: {
  after: readonly EffectItem[];
  before: readonly EffectItem[];
}) {
  const sizes = new Map(before.map((item) => [item.key, item.lessons ?? 1]));

  return after.flatMap((item) => {
    const added = (item.lessons ?? 1) - (sizes.get(item.key) ?? 0);
    return added > 0 ? [{ added, skillId: item.skillId }] : [];
  });
}

export function getPathEffect({
  built,
  context,
  previousPath,
}: {
  built: BuiltPath;
  context: PlanContext;
  previousPath?: BuiltPath["items"];
}) {
  const before =
    previousPath?.filter((item) => LEARN_KINDS.has(item.kind)) ??
    context.items.flatMap((item) =>
      item.kind === "chapter" || item.kind === "lesson"
        ? [
            {
              ...item,
              key: getItemKey({ ...item, kind: item.kind }),
              lessons: item.lessons ?? null,
            },
          ]
        : [],
    );

  const after = built.items.filter((item) => LEARN_KINDS.has(item.kind));
  const added = netPathChange({ after, before });
  const removed = netPathChange({ after: before, before: after });

  const bySkill = new Map(
    [context.state.graph, built.graph].flatMap((graph) =>
      graph.skills.map((skill) => [skill.skillId, skill.name] as const),
    ),
  );

  return {
    lessonsAdded: added.reduce((count, item) => count + item.added, 0),
    lessonsRemoved: removed.reduce((count, item) => count + item.added, 0),
    topics: [
      ...new Set([...added, ...removed].flatMap(({ skillId }) => bySkill.get(skillId ?? "") ?? [])),
    ],
  };
}

export async function computePath({
  client,
  context,
  now = new Date(),
  relearnSkillIds,
  state = context.state,
}: {
  client?: Pick<TransactionClient, "goalSet" | "lesson">;
  context: PlanContext;
  now?: Date;
  relearnSkillIds?: ReadonlySet<string>;
  state?: PlanState;
}) {
  const loaded = await loadPathInputs({ client, context, now, relearnSkillIds, state });
  const built = buildPath(loaded.input);
  const settings = contentSettings(built.settings);
  const saved = { ...state, graph: loaded.fullGraph, settings: built.settings };

  const inputsKey = `path:${hashKeyed({
    aim: state.goal.aim,
    date: context.goal.kind === "exam" ? state.goal.targetDate : null,
    graph: loaded.fullGraph,
    items: built.items.map(({ completedAt: _completedAt, id: _id, ...item }) => item),
    languageFocus: state.goal.languageFocus,
    settings,
  })}`;

  return {
    bases: loaded.bases,
    built,
    effect: getPathEffect({ built, context }),
    examSubjects: loaded.examSubjects,
    inputsKey,
    openSetKeys: [...(loaded.input.openSetKeys ?? [])],
    reopenedItemIds: loaded.reopenedItemIds,
    state: saved,
  };
}

export type ComputedPath = Awaited<ReturnType<typeof computePath>>;
