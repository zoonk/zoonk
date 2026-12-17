import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, prisma } from "@zoonk/db";
import { settlePlanOpening } from "../../goals/_utils/plan-opening";
import { clearChangedTestFocus } from "../../learner/placement/_utils/focus-test-record";
import { keepSummaryCurrent } from "../../learner/placement/_utils/test-sitting";
import { writeOpenLessonStates } from "../../sets/_utils/open-lesson-states";
import { oweDatedPapers, reconcileClosingStop } from "../../sets/_utils/study-choice-writes";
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
import { loadPathSet } from "./load-path-inputs";
import { type OnPathLessonStates, readOpenPathLessonStates } from "./open-lesson-states";
import { isPathOperation, isPathProposal } from "./path-operations";
import { savePathItems } from "./save-path-items";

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

  const changes = await tx.planChange.findMany({
    select: {
      id: true,
      kind: true,
      payload: true,
      snapshot: { select: { changeId: true } },
      status: true,
    },
    where: {
      OR: [{ status: "proposed" }, { snapshot: { isNot: null }, status: "applied" }],
      planId: plan.id,
    },
  });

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
    await tx.planChange.updateMany({ data: { status: "replaced" }, where: { id: { in: stale } } });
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
    await tx.planChange.update({
      data: {
        payload: toPlanChangePayload({
          ...parsePlanChangePayload(open.payload),
          ...(keepsOpenUndo === "testOut"
            ? { testOutRescheduled: true }
            : { replannedSince: true }),
          versionAfter: plan.version + 1,
        }),
      },
      where: { id: open.id },
    });
  }

  await tx.planChangeSnapshot.deleteMany({
    where: {
      change: { planId: plan.id },
      ...(open && keepsOpenUndo && { changeId: { not: open.id } }),
    },
  });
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

  const { count } = await tx.plan.updateMany({
    data: {
      ...(owesNew && { connectionsCheckedAt: null }),
      graph,
      inputsKey: computed.inputsKey,
      phases: built.phases,
      settings: state.settings,
      sourceSkillIds,
      version: { increment: 1 },
    },
    where: { id: plan.id, inputVersion: plan.inputVersion, version: plan.version },
  });

  if (count === 0) {
    throw new PlanConflictError();
  }

  const examGoal = await clearChangedTestFocus({ areas: state.settings.focusAreas, goal, tx });
  const details = getLanguageDetails({ goal, state });
  const date = goal.kind === "exam" ? getStateTargetDate(state) : goal.targetDate;
  const changesDate = date?.getTime() !== goal.targetDate?.getTime();

  const updated =
    details || changesDate
      ? await tx.goal.update({
          data: { ...(details && { details }), ...(changesDate && { targetDate: date }) },
          where: { id: goal.id },
        })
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
  onLessonStates,
  revalidate = true,
}: {
  afterChange?: (tx: TransactionClient, changeId: string) => Promise<unknown>;
  change?: PlanChangeRecord;
  computed: ComputedPath;
  context: PlanContext;
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  keepsOpenUndo?: boolean | "testOut";
  onLessonStates?: OnPathLessonStates;
  revalidate?: boolean;
}): Promise<string | null> {
  const changeId = await prisma.$transaction(async (tx) => {
    const plan = await markPlanWrite(tx, context.plan);
    const pathSet = await loadPathSet(tx, context, computed.state);

    if (!isDeepStrictEqual(pathSet, computed.pathSet)) {
      throw new PlanConflictError();
    }

    if (pathSet.replaceId) {
      await tx.goalSet.delete({ where: { id: pathSet.replaceId } });
    }

    const held = pathSet.keys;
    await writePathMetadata({ computed, context: { ...context, plan }, tx });
    await savePathItems({ context, items: computed.built.items, openKeys: held, tx });
    await maintainChanges({ context, keepsOpenUndo, tx });

    const settings = { after: computed.state.settings, before: context.state.settings };
    await reconcileClosingStop(tx, { ...settings, goal: context.goal, today: context.today });

    if (context.goal.kind === "exam") {
      await oweDatedPapers(tx, { ...settings, goal: context.goal });
    }

    if (context.goal.kind === "learn") {
      await applyStartsToNewLessons({ context, items: computed.built.items, tx });
    }

    await extraWrites?.(tx);
    await settlePlanOpening(tx, { goal: context.goal, items: computed.built.items });

    if (held.length > 0) {
      const goalId = context.goal.id;
      const write = onLessonStates ?? writeOpenLessonStates;
      await write(tx, { goalId, lessons: await readOpenPathLessonStates(tx, goalId) });
    }

    if (!change) {
      return null;
    }

    const created = await tx.planChange.create({
      data: {
        kind: change.kind,
        payload: { ...change.payload, versionAfter: context.plan.version + 1 },
        planId: plan.id,
        reason: change.reason,
        status: change.status,
        ...change.provenance,
      },
    });

    await afterChange?.(tx, created.id);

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
