import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, and, found, or, prisma } from "@zoonk/db";
import { settlePlanOpening } from "../../goals/_utils/plan-opening";
import { clearChangedTestFocus } from "../../learner/placement/_utils/focus-test-record";
import { keepSummaryCurrent } from "../../learner/placement/_utils/test-sitting";
import { settleOnboardingMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { oweDatedPapers, settlePracticeChange } from "../../stops/_utils/study-choice-writes";
import { markPlanWrite } from "../_utils/mark-plan-write";
import {
  UNDOABLE_KINDS,
  isUndoableChange,
  parsePlanChangePayload,
  toPlanChangePayload,
} from "../_utils/plan-change-payload";
import { type PlanContext, getStateTargetDate } from "../_utils/plan-context";
import { savePlanSnapshot } from "../_utils/plan-snapshot";
import { getLanguageDetails } from "../_utils/plan-unchanged";
import { type PlanChangeRecord, revalidatePlanTags } from "../_utils/replan";
import { keepGoalConnections } from "../goal-connections";
import { PlanConflictError } from "../plan-conflict";
import { applyStartsToNewLessons } from "./apply-starts-to-new-lessons";
import { type ComputedPath } from "./compute-path";
import { loadStartedItemIds } from "./load-path-inputs";
import { isPathOperation, isPathProposal } from "./path-operations";
import { savePathItems } from "./save-path-items";
import { toStoredGraph } from "./stored-graph";

async function maintainChanges({
  context,
  keepsOpenUndo,
  tx,
}: {
  context: PlanContext;
  keepsOpenUndo: boolean | "testOut";
  tx: TransactionClient;
}) {
  const { plan } = context;

  const changes = await tx.orm.public.PlanChange.where((row) =>
    and(
      or(row.status.eq("proposed"), and(row.snapshot.some(), row.status.eq("applied"))),
      row.planId.eq(plan.id),
    ),
  )
    .select("id", "kind", "payload", "status")
    .include("snapshot", (snapshot) => snapshot.select("changeId"))
    .all();

  const stale = changes.flatMap(({ id, payload, status }) =>
    status === "proposed" &&
    !isPathProposal({
      goalKind: context.goal.kind,
      operations: parsePlanChangePayload(payload).operations,
    })
      ? [id]
      : [],
  );

  if (stale.length > 0) {
    await tx.orm.public.PlanChange.where((row) => row.id.in(stale)).updateAndCount({
      status: "replaced",
    });
  }

  const open = changes.find((change) => {
    const payload = parsePlanChangePayload(change.payload);

    return (
      change.status === "applied" &&
      change.snapshot &&
      (keepsOpenUndo !== "testOut" || change.kind === "testedOut") &&
      UNDOABLE_KINDS.has(change.kind) &&
      payload.versionAfter === plan.version &&
      (payload.operations.length === 0 ||
        payload.operations.some((operation) => isPathOperation(operation, context.goal.kind)))
    );
  });

  if (open && keepsOpenUndo) {
    await found(
      tx.orm.public.PlanChange.where({ id: open.id }).updateAll({
        payload: toPlanChangePayload({
          ...parsePlanChangePayload(open.payload),
          ...(keepsOpenUndo === "testOut"
            ? { testOutRescheduled: true }
            : { replannedSince: true }),
          versionAfter: plan.version + 1,
        }),
      }),
    );
  }

  await tx.orm.public.PlanChangeSnapshot.where((row) => row.change.some({ planId: plan.id }))
    .with(
      (query) =>
        open !== undefined && keepsOpenUndo && query.where((row) => row.changeId.neq(open.id)),
    )
    .deleteAndCount();
}

async function writePathMetadata({
  computed,
  context,
  tx,
}: {
  computed: ComputedPath;
  context: PlanContext;
  tx: TransactionClient;
}) {
  const { plan, goal } = context;
  const { built, state } = computed;

  const { graph, owesNew } = keepGoalConnections({
    current: context.state.graph,
    next: state.graph,
  });

  const sourceSkillIds = [
    ...new Set([
      ...context.state.graph.skills.map((skill) => skill.skillId),
      ...graph.skills.map((skill) => skill.skillId),
      ...(graph.extraSkills ?? []).map((skill) => skill.skillId),
      ...(graph.optionSkills ?? []).map((skill) => skill.skillId),
    ]),
  ].toSorted();

  const count = await tx.orm.public.Plan.where({
    id: plan.id,
    inputVersion: plan.inputVersion,
    version: plan.version,
  }).updateAndCount((current, { fns }) => ({
    ...(owesNew && { connectionsCheckedAt: null }),
    graph: toStoredGraph(graph),
    inputsKey: computed.inputsKey,
    lastStage: built.lastStage,
    settings: state.settings,
    sourceSkillIds,
    version: fns.add(current.version, 1),
  }));

  if (count === 0) {
    throw new PlanConflictError();
  }

  const examGoal = await clearChangedTestFocus({ areas: state.settings.focusAreas, goal, tx });
  const details = getLanguageDetails({ goal, state });
  const date = goal.kind === "exam" ? getStateTargetDate(state) : goal.targetDate;
  const changesDate = date?.getTime() !== goal.targetDate?.getTime();

  const updated =
    details || changesDate
      ? await found(
          tx.orm.public.Goal.where({ id: goal.id }).updateAll({
            ...(details && { details }),
            ...(changesDate && { targetDate: date }),
          }),
        )
      : examGoal;

  if (updated?.kind === "exam") {
    await keepSummaryCurrent({ goal: updated, plan: state, tx });
  }
}

export async function commitPath({
  afterChange,
  change,
  computed,
  context,
  extraWrites,
  keepsOpenUndo = false,
  revalidate = true,
}: {
  afterChange?: (tx: TransactionClient, changeId: string) => Promise<unknown>;
  change?: PlanChangeRecord;
  computed: ComputedPath;
  context: PlanContext;
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  keepsOpenUndo?: boolean | "testOut";
  revalidate?: boolean;
}): Promise<string | null> {
  const changeId = await prisma.transaction(async (tx) => {
    const plan = await markPlanWrite(tx, context.plan);
    const started = await loadStartedItemIds(tx, context.goal.id);

    if (!isDeepStrictEqual(started, computed.startedItemIds)) {
      throw new PlanConflictError();
    }

    await writePathMetadata({ computed, context: { ...context, plan }, tx });
    await savePathItems({ context, items: computed.built.items, tx });
    await maintainChanges({ context, keepsOpenUndo, tx });

    const settings = { after: computed.state.settings, before: context.state.settings };
    await settlePracticeChange(tx, { ...settings, goal: context.goal, today: context.today });

    if (context.goal.kind === "exam") {
      await oweDatedPapers(tx, { ...settings, goal: context.goal });
    }

    if (context.goal.kind === "learn") {
      await applyStartsToNewLessons({ context, items: computed.built.items, tx });
    }

    await extraWrites?.(tx);
    await settlePlanOpening(tx, { goal: context.goal, items: computed.built.items });

    // An accepted proposal is applied by `extraWrites`, so its steps settle here too.
    if (!change) {
      await settleOnboardingMissions(tx, { userId: context.goal.userId });
      return null;
    }

    const created = await tx.orm.public.PlanChange.create({
      kind: change.kind,
      payload: { ...change.payload, versionAfter: context.plan.version + 1 },
      planId: plan.id,
      reason: change.reason,
      status: change.status,
      ...change.provenance,
    });

    await afterChange?.(tx, created.id);
    await settleOnboardingMissions(tx, { userId: context.goal.userId });

    if (isUndoableChange(created)) {
      await savePlanSnapshot({ changeId: created.id, context, tx });
    }

    return created.id;
  });

  if (revalidate) {
    revalidatePlanTags(context.goal.userId);
  }

  return changeId;
}
