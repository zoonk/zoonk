import "server-only";
import { prisma } from "@zoonk/db";
import { trackPlanEdited } from "../../analytics/track-plan-edited";
import { oweGoalLessons } from "../../follow-ups/owe-goal-lessons";
import { findOwnedPlan } from "../_utils/owned-plan";
import { applyChangeOperations } from "../_utils/part-areas";
import { toPlanChangePayload } from "../_utils/plan-change-payload";
import { type PlanContext } from "../_utils/plan-context";
import { assertPlanTargetDates } from "../_utils/plan-target-dates";
import { loadPlanAtToken } from "../_utils/plan-token";
import { ensureQuickBaseLessons } from "../_utils/quick-bases";
import { replaceWaitingProposals } from "../_utils/replace-waiting-proposals";
import { revalidatePlanTags } from "../_utils/replan";
import { PlanConflictError, withPlanRetry } from "../plan-conflict";
import { type PlanOperation } from "../plan-contract";
import { type PathChangePreview, type PathChangeView } from "../plan-path-view-contract";
import { type PlanOperationError } from "../planner/plan-operations";
import { commitPath } from "./commit-path";
import { computePath, getPathEffect, hasSavedPath } from "./compute-path";
import { type OnPathLessonStates } from "./open-lesson-states";
import { isVisiblePathChange, toPathChangeView } from "./path-change-view";
import { isPathOperation } from "./path-operations";

type PathEditInput = {
  goalId: string;
  input: { operations: readonly PlanOperation[]; timeZone?: string | null };
};

type InvalidEdit = { error: PlanOperationError | "retiredOperation"; status: "invalid" };

async function evaluatePathEdit({
  context,
  operations,
  writes,
}: {
  context: PlanContext;
  operations: readonly PlanOperation[];
  writes: boolean;
}) {
  if (
    operations.length === 0 ||
    !operations.every((operation) => isPathOperation(operation, context.goal.kind))
  ) {
    return { error: "retiredOperation", status: "invalid" } as const;
  }

  assertPlanTargetDates({ context, operations });

  const applied = await applyChangeOperations({ context, operations });

  if ("error" in applied) {
    return { error: applied.error, status: "invalid" } as const;
  }

  if (writes) {
    await ensureQuickBaseLessons(applied.state.settings);
  }

  const now = new Date();
  const computed = await computePath({ context, now, state: applied.state });
  const before = hasSavedPath(context.plan.inputsKey) ? null : await computePath({ context, now });

  const effect = before
    ? getPathEffect({ built: computed.built, context, previousPath: before.built.items })
    : computed.effect;

  return {
    computed: { ...computed, effect },
    operations: applied.operations,
    status: "evaluated" as const,
    unchanged: computed.inputsKey === (before?.inputsKey ?? context.plan.inputsKey),
  };
}

export async function previewPathChange({
  goalId,
  input,
}: PathEditInput): Promise<
  | InvalidEdit
  | { preview: PathChangePreview; status: "ready" }
  | { status: "notFound" | "unauthorized" }
> {
  const owned = await findOwnedPlan({ goalId, timeZone: input.timeZone });

  if (owned.status !== "ready") {
    return owned;
  }

  const result = await evaluatePathEdit({ ...input, context: owned.context, writes: false });

  if (result.status !== "evaluated") {
    return result;
  }

  const ready = owned.context.state.graph.skills.length > 0;

  return {
    preview: { effect: ready ? result.computed.effect : null, ready, unchanged: result.unchanged },
    status: "ready",
  };
}

async function commitPathEdit({
  context,
  edit,
  onLessonStates,
  reason,
  source,
}: {
  context: PlanContext;
  edit: Extract<Awaited<ReturnType<typeof evaluatePathEdit>>, { status: "evaluated" }>;
  onLessonStates?: OnPathLessonStates;
  reason: string;
  source: string;
}) {
  const { computed, operations } = edit;

  return commitPath({
    change: {
      kind: "edited",
      payload: toPlanChangePayload({ operations, pathEffect: computed.effect, source }),
      reason,
      status: "applied",
    },
    computed,
    context,
    extraWrites: async (tx) => {
      await replaceWaitingProposals({
        applied: true,
        operations,
        planId: context.plan.id,
        source,
        tx,
      });

      await oweGoalLessons({ db: tx, goalId: context.goal.id, userId: context.goal.userId });
    },
    onLessonStates,
  });
}

type AppliedEdit =
  | InvalidEdit
  | { change: PathChangeView; changeId: string; status: "applied" }
  | { status: "notFound" | "unchanged" };

export async function applyPathEdit({
  context,
  onLessonStates,
  operations,
  reason = "",
}: {
  context: PlanContext;
  onLessonStates?: OnPathLessonStates;
  operations: readonly PlanOperation[];
  reason?: string;
}): Promise<AppliedEdit> {
  const edit = await evaluatePathEdit({ context, operations, writes: true });

  if (edit.status !== "evaluated") {
    return edit;
  }

  if (edit.unchanged) {
    return { status: "unchanged" };
  }

  const changeId = await commitPathEdit({
    context,
    edit,
    onLessonStates,
    reason,
    source: "learner",
  });

  if (!changeId) {
    return { status: "unchanged" };
  }

  const { goal } = context;

  trackPlanEdited({
    changeKind: edit.operations.map((operation) => operation.kind).join(","),
    goalId: goal.id,
    userId: goal.userId,
  });

  const change = await loadPathEditResult({ changeId, context, readLatest: true });
  return change ? { change, changeId, status: "applied" } : { status: "notFound" };
}

export async function changeGoalPath({
  goalId,
  input,
  onLessonStates,
}: PathEditInput & { onLessonStates?: OnPathLessonStates }): Promise<
  AppliedEdit | { status: "unauthorized" }
> {
  return withPlanRetry(async () => {
    const owned = await findOwnedPlan({ goalId, timeZone: input.timeZone });

    return owned.status === "ready"
      ? applyPathEdit({ context: owned.context, onLessonStates, operations: input.operations })
      : owned;
  });
}

export async function proposePathChange({
  goalId,
  operations,
  provenance,
  reason,
  source,
}: {
  goalId: string;
  operations: readonly PlanOperation[];
  provenance?: { generatedAt: Date; model: string; promptVersion: string; runId: string };
  reason: string;
  source: string;
}): Promise<
  InvalidEdit | { status: "notFound" | "unchanged" } | { changeId: string; status: "proposed" }
> {
  return withPlanRetry(async () => {
    const context = await loadPlanAtToken(goalId);

    if (!context) {
      return { status: "notFound" };
    }

    const edit = await evaluatePathEdit({ context, operations, writes: false });

    if (edit.status !== "evaluated") {
      return edit;
    }

    if (edit.unchanged) {
      return { status: "unchanged" };
    }

    const change = await prisma.$transaction(async (tx) => {
      const basis = await tx.plan.findUnique({
        select: { inputVersion: true, version: true },
        where: { id: context.plan.id },
      });

      if (
        basis?.version !== context.plan.version ||
        basis.inputVersion !== context.plan.inputVersion
      ) {
        throw new PlanConflictError();
      }

      await replaceWaitingProposals({
        applied: false,
        operations,
        planId: context.plan.id,
        source,
        tx,
      });

      return tx.planChange.create({
        data: {
          kind: "edited",
          payload: toPlanChangePayload({
            operations: edit.operations,
            pathEffect: edit.computed.effect,
            source,
          }),
          planId: context.plan.id,
          ...provenance,
          reason,
          status: "proposed",
        },
        select: { id: true },
      });
    });

    revalidatePlanTags(context.goal.userId);

    return { changeId: change.id, status: "proposed" };
  });
}

export async function loadPathEditResult({
  context,
  readLatest = false,
  changeId,
}: {
  context: PlanContext;
  readLatest?: boolean;
  changeId: string;
}): Promise<PathChangeView | null> {
  const [plan, row] = await Promise.all([
    readLatest
      ? prisma.plan.findUnique({ select: { version: true }, where: { id: context.plan.id } })
      : context.plan,
    prisma.planChange.findFirst({
      include: { snapshot: { select: { changeId: true } } },
      where: { id: changeId, planId: context.plan.id },
    }),
  ]);

  return plan && row && isVisiblePathChange(row, context)
    ? toPathChangeView({
        change: row,
        context: { ...context, plan: { ...context.plan, version: plan.version } },
        hasSnapshot: row.snapshot !== null,
      })
    : null;
}

export { evaluatePathEdit };
