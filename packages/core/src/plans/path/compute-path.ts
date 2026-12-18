import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type Wording } from "../../library/exams/words/learner-exam";
import { type PlanContext } from "../_utils/plan-context";
import { hashKeyed } from "../_utils/plan-inputs-key";
import { LEARN_KINDS } from "../path/plan-item-rules";
import { type PlanState } from "../path/plan-state";
import { type BuiltPath, buildPath, readPathItem } from "./build-path";
import { loadPathInputs } from "./load-path-inputs";

export function hasSavedPath(inputsKey: string | null): boolean {
  return inputsKey?.startsWith("stages:") ?? false;
}

type EffectItem = Pick<BuiltPath["items"][number], "key" | "lessonId" | "lessons" | "skillId">;

/** A topic not outlined yet counts once, however many slices the path cuts it into. */
function sizeLessons(items: readonly EffectItem[]) {
  const groups = Map.groupBy(items, (item) =>
    item.lessonId ? item.key : (item.skillId ?? item.key),
  );

  return new Map(
    [...groups].map(([key, own]) => [
      key,
      {
        lessons: own.reduce((sum, item) => sum + (item.lessons ?? 1), 0),
        skillId: own[0]?.skillId ?? null,
      },
    ]),
  );
}

function netPathChange({
  after,
  before,
}: {
  after: readonly EffectItem[];
  before: readonly EffectItem[];
}) {
  const sizes = sizeLessons(before);

  return [...sizeLessons(after)].flatMap(([key, { lessons, skillId }]) => {
    const added = lessons - (sizes.get(key)?.lessons ?? 0);
    return added > 0 ? [{ added, skillId }] : [];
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
    context.items.flatMap((item) => {
      const saved = LEARN_KINDS.has(item.kind) ? readPathItem(item) : null;
      return saved ? [saved] : [];
    });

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

export function pathInputsKey({
  goal,
  items,
  state,
}: {
  goal: Pick<PlanContext["goal"], "kind">;
  items: BuiltPath["items"];
  state: PlanState;
}) {
  return `stages:${hashKeyed({
    aim: state.goal.aim,
    date: goal.kind === "exam" ? state.goal.targetDate : null,
    graph: state.graph,
    items: items.map(({ completedAt: _completedAt, id: _id, ...item }) => item),
    languageFocus: state.goal.languageFocus,
    // Keep the old default in the fingerprint so unchanged saved paths keep their key.
    settings: { ...state.settings, team: null },
  })}`;
}

export async function computePath({
  client,
  context,
  now = new Date(),
  preview,
  relearnSkillIds,
  state = context.state,
  wording,
}: {
  client?: Pick<TransactionClient, "lesson" | "studySessionBlock">;
  context: PlanContext;
  now?: Date;
  /** A change's preview, which counts the quick lessons its save creates before they exist. */
  preview?: boolean;
  relearnSkillIds?: ReadonlySet<string>;
  state?: PlanState;
  wording?: Wording;
}) {
  const loaded = await loadPathInputs({
    client,
    context,
    now,
    quickLessonStandIns: preview,
    relearnSkillIds,
    state,
    wording,
  });

  const built = buildPath(loaded.input);
  const saved = { ...state, graph: loaded.fullGraph, settings: built.settings };

  return {
    bases: loaded.bases,
    built,
    effect: getPathEffect({ built, context }),
    examSubjects: loaded.examSubjects,
    inputsKey: pathInputsKey({ goal: context.goal, items: built.items, state: saved }),
    reopenedItemIds: loaded.reopenedItemIds,
    startedItemIds: loaded.startedItemIds,
    state: saved,
  };
}

export type ComputedPath = Awaited<ReturnType<typeof computePath>>;
