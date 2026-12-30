import "server-only";
import { PlanItemKind, PlanItemStatus, type TransactionClient, tables } from "@zoonk/db";
import { z } from "zod";
import { readFocusTestRecord } from "../../learner/placement/focus-test-state";
import { isSameFocus } from "../../learner/placement/focus-test-summary";
import { withLessonSubjects } from "../path/lesson-subject";
import {
  type PlanState,
  parsePlanGraph,
  parsePlanSettings,
  planStateSchema,
} from "../path/plan-state";
import { readStageIds } from "../path/saved-stage-ids";
import { type ContextPlanItem, type PlanContext } from "./plan-context";
import { planItemFactsSchema, readPlanItemFacts } from "./plan-item-facts";

const snapshotItemSchema = z.object({
  chapterId: z.string().nullable(),
  completedAt: z.iso.datetime().nullable(),
  facts: planItemFactsSchema.nullable(),
  id: z.string(),
  kind: z.enum(PlanItemKind),
  lessonId: z.string().nullable(),
  lessons: z.int().nullable(),
  skillId: z.string().nullable(),
  /** Only snapshots of the release before `stageId` hold it. */
  stage: z.int().nullable().default(null),
  stageId: z.int().nullable().default(null),
  status: z.enum(PlanItemStatus),
  titleSnapshot: z.string(),
});

const planSnapshotSchema = z.object({
  inputsKey: z.string().nullable(),
  items: z.array(snapshotItemSchema),
  state: z.object({ goal: planStateSchema.shape.goal, graph: z.unknown(), settings: z.unknown() }),
  testFocus: z.array(z.string()).nullable().optional(),
});

export type PlanSnapshot = {
  inputsKey: string | null;
  items: ContextPlanItem[];
  state: PlanState;
  testFocus?: string[] | null;
};

function toPlanSnapshot(context: PlanContext) {
  const focus = readFocusTestRecord(context.goal)?.focus;

  return {
    inputsKey: context.plan.inputsKey,
    items: context.items.map((item) => ({
      chapterId: item.chapterId,
      completedAt: item.completedAt?.toISOString() ?? null,
      facts: readPlanItemFacts(item.facts),
      id: item.id,
      kind: item.kind,
      lessonId: item.lessonId,
      lessons: item.lessons ?? null,
      skillId: item.skillId,
      stageId: item.stageId,
      status: item.status,
      titleSnapshot: item.titleSnapshot,
    })),
    state: context.state,
    ...(focus !== undefined && {
      testFocus: focus && isSameFocus(focus, context.state.settings.focusAreas) ? focus : null,
    }),
  };
}

export async function savePlanSnapshot({
  changeId,
  context,
  tx,
}: {
  changeId: string;
  context: PlanContext;
  tx: TransactionClient;
}): Promise<void> {
  await tx.insert(tables.planChangeSnapshots).values({ changeId, plan: toPlanSnapshot(context) });
}

export function parsePlanSnapshot(
  value: unknown,
  { lastStage }: { lastStage: number },
): PlanSnapshot | null {
  const parsed = planSnapshotSchema.safeParse(value);

  if (!parsed.success) {
    return null;
  }

  const { items: saved, state, ...plan } = parsed.data;
  const items = readStageIds({ inputsKey: plan.inputsKey, items: saved, lastStage });
  const graph = parsePlanGraph(state.graph);

  return {
    ...plan,
    items: withLessonSubjects(items, graph).map((item, position) => ({
      ...item,
      completedAt: item.completedAt ? new Date(item.completedAt) : null,
      position,
    })),
    state: { goal: state.goal, graph, settings: parsePlanSettings(state.settings) },
  };
}
