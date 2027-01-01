import "server-only";
import { type Wording } from "../../library/exams/words/learner-exam";
import { type PathContext } from "../_utils/plan-context";
import { hashKeyed } from "../_utils/plan-inputs-key";
import { LEARN_KINDS } from "../path/plan-item-rules";
import { type ChapterMove, type PlanState } from "../path/plan-state";
import { type BuiltPath, buildPath, readPathItem } from "./build-path";
import { loadPathInputs } from "./load-path-inputs";
import { PATH_KEY } from "./path-key";

type EffectItem = Pick<
  BuiltPath["items"][number],
  "key" | "lessonId" | "lessons" | "skillId" | "status"
>;

/**
 * A topic not outlined yet counts once, however many slices the path cuts it into. A lesson left
 * out isn't in the plan, though its row stays to be added back.
 */
function sizeLessons(items: readonly EffectItem[]) {
  const groups = Map.groupBy(
    items.filter((item) => item.status !== "skipped"),
    (item) => (item.lessonId ? item.key : (item.skillId ?? item.key)),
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
  context: PathContext;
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

function pathInputsKey({
  goal,
  items,
  state,
}: {
  goal: Pick<PathContext["goal"], "kind">;
  items: BuiltPath["items"];
  state: PlanState;
}) {
  return `${PATH_KEY}${hashKeyed({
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
  context,
  moving,
  now = new Date(),
  preview,
  relearnSkillIds,
  state: asked = context.state,
  wording,
}: {
  context: PathContext;
  moving?: readonly ChapterMove[];
  now?: Date;
  /** A change's preview, which counts the quick lessons its save creates before they exist. */
  preview?: boolean;
  relearnSkillIds?: ReadonlySet<string>;
  state?: PlanState;
  /** `read` for a path nothing is saved from, which may show an exam's official words. */
  wording?: Wording;
}) {
  // One added back waits for the chapter underway, so a lesson open in it isn't interrupted.
  const interrupts = moving?.some((move) => !move.afterCurrent);

  const state = interrupts
    ? { ...asked, settings: { ...asked.settings, chaptersMovedAt: now.toISOString() } }
    : asked;

  const loaded = await loadPathInputs({
    context,
    moving,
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
    startedItems: loaded.startedItems,
    state: saved,
  };
}

export type ComputedPath = Awaited<ReturnType<typeof computePath>>;
