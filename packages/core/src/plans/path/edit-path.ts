import "server-only";
import { isDeepStrictEqual } from "node:util";
import { prisma } from "@zoonk/db";
import { trackPlanEdited } from "../../analytics/track-plan-edited";
import { oweGoalLessons } from "../../follow-ups/owe-goal-lessons";
import { findOfficialDate } from "../_utils/official-date-conflict";
import { findOwnedPlan } from "../_utils/owned-plan";
import { applyChangeOperations } from "../_utils/part-areas";
import { toPlanChangePayload } from "../_utils/plan-change-payload";
import { type PlanContext } from "../_utils/plan-context";
import { assertPlanTargetDates } from "../_utils/plan-target-dates";
import { loadPlanAtToken } from "../_utils/plan-token";
import { ensureQuickBaseLessons } from "../_utils/quick-bases";
import { replaceWaitingProposals } from "../_utils/replace-waiting-proposals";
import { type PlanChangeRecord, revalidatePlanTags } from "../_utils/replan";
import { type ProposalAnswer, savePlanProposal } from "../_utils/save-plan-proposal";
import { type PlanOperationError } from "../path/plan-operations";
import { withPlanRetry } from "../plan-conflict";
import { type PlanOperation } from "../plan-contract";
import { type PathChangePreview, type PathChangeView } from "../plan-path-view-contract";
import { commitPath } from "./commit-path";
import { computePath, getPathEffect } from "./compute-path";
import { type OnPathLessonStates } from "./open-lesson-states";
import { isVisiblePathChange, toPathChangeView } from "./path-change-view";
import { readDeepeningCard } from "./path-deepening-card";
import { isPathOperation } from "./path-operations";
import { asksClosedBaseChoice } from "./plan-bases";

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

  const now = new Date();
  const before = await computePath({ context, now });

  if (asksClosedBaseChoice({ bases: before.bases, operations: applied.operations })) {
    return { error: "baseChoiceClosed", status: "invalid" } as const;
  }

  if (writes) {
    await ensureQuickBaseLessons(applied.state.settings);
  }

  const computed = await computePath({ context, now, preview: !writes, state: applied.state });

  const effect = getPathEffect({
    built: computed.built,
    context,
    previousPath: before.built.items,
  });

  const unchangedStart =
    applied.operations.every(({ kind }) => kind === "setAreaStart") &&
    isDeepStrictEqual(
      before.built.items.map(({ key }) => key),
      computed.built.items.map(({ key }) => key),
    );

  return {
    computed: { ...computed, effect },
    operations: applied.operations,
    status: "evaluated" as const,
    unchanged: computed.inputsKey === before.inputsKey || unchangedStart,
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
  extraWrites,
  onLessonStates,
  reason,
  source,
}: {
  context: PlanContext;
  edit: Extract<Awaited<ReturnType<typeof evaluatePathEdit>>, { status: "evaluated" }>;
  extraWrites?: Parameters<typeof commitPath>[0]["extraWrites"];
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

      await extraWrites?.(tx);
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
  extraWrites,
  onLessonStates,
  operations,
  reason = "",
  source = "learner",
}: {
  context: PlanContext;
  extraWrites?: Parameters<typeof commitPath>[0]["extraWrites"];
  onLessonStates?: OnPathLessonStates;
  operations: readonly PlanOperation[];
  reason?: string;
  source?: string;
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
    extraWrites,
    onLessonStates,
    reason,
    source,
  });

  if (!changeId) {
    return { status: "unchanged" };
  }

  trackPlanEdited({
    changeKind: edit.operations.map((operation) => operation.kind).join(","),
    goalId: context.goal.id,
    userId: context.goal.userId,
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
  answer,
  extraWrites,
  isDue,
  noticeId,
  retryOnConflict = true,
  goalId,
  operations,
  provenance = null,
  reason,
  releaseId,
  source,
  timeZone,
}: {
  extraWrites?: Parameters<typeof savePlanProposal>[0]["extraWrites"];
  isDue?: (context: PlanContext) => boolean;
  noticeId?: string | null;
  retryOnConflict?: boolean;
  answer?: Omit<ProposalAnswer, "keepOfferSize">;
  goalId: string;
  operations: readonly PlanOperation[];
  provenance?: PlanChangeRecord["provenance"] | null;
  reason: string;
  /** The course release whose new topics this offers, so a goal is offered each release once. */
  releaseId?: string;
  source: string;
  timeZone?: string;
}): Promise<
  | InvalidEdit
  | { status: "notDue" | "notFound" | "unchanged" }
  | { changeId: string; replaced: string[]; status: "proposed" }
> {
  const propose = async () => {
    const context = await loadPlanAtToken(goalId, { timeZone });

    if (!context) {
      return { status: "notFound" } as const;
    }

    if (isDue && !isDue(context)) {
      return { status: "notDue" } as const;
    }

    const edit = await evaluatePathEdit({ context, operations, writes: false });

    if (edit.status !== "evaluated") {
      return edit;
    }

    if (edit.unchanged) {
      return { status: "unchanged" } as const;
    }

    const officialDate = await findOfficialDate({ context, operations: edit.operations });
    const deepen = readDeepeningCard({ built: edit.computed.built, operations: edit.operations });

    const change = await savePlanProposal({
      answer,
      context,
      extraWrites,
      operations: edit.operations,
      payload: toPlanChangePayload({
        ...(deepen && { deepen }),
        noticeId,
        officialDate,
        operations: edit.operations,
        pathEffect: edit.computed.effect,
        ...(releaseId && { releaseId }),
        source,
      }),
      provenance,
      reason,
      source,
    });

    if (!change) {
      return { status: "notDue" } as const;
    }

    revalidatePlanTags(context.goal.userId);

    return { changeId: change.id, replaced: change.replaced, status: "proposed" } as const;
  };

  return retryOnConflict ? withPlanRetry(propose) : propose();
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
