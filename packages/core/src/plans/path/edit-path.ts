import "server-only";
import { trackPlanEdited } from "../../analytics/track-plan-edited";
import { owePlanStartLessons } from "../../follow-ups/owe-goal-lessons";
import { checkMockTurns } from "../../stops/_utils/dated-mocks";
import { findOfficialDate } from "../_utils/official-date-conflict";
import { findOwnedPlan } from "../_utils/owned-plan";
import { applyChangeOperations } from "../_utils/part-areas";
import { toPlanChangePayload } from "../_utils/plan-change-payload";
import { type PlanContext } from "../_utils/plan-context";
import { assertPlanTargetDates } from "../_utils/plan-target-dates";
import { loadPlanAtToken } from "../_utils/plan-token";
import { ensureQuickBaseLessons } from "../_utils/quick-bases";
import { readChangeWithUndo } from "../_utils/read-plan-changes";
import { replaceWaitingProposals } from "../_utils/replace-waiting-proposals";
import { type PlanChangeRecord, revalidatePlanTags } from "../_utils/replan";
import { type ProposalAnswer, savePlanProposal } from "../_utils/save-plan-proposal";
import { type PlanOperationError } from "../path/plan-operations";
import { withPlanRetry } from "../plan-conflict";
import { type PlanOperation } from "../plan-contract";
import { type PathChangePreview, type PathChangeView } from "../plan-path-view-contract";
import { getMovingChapters } from "./chapter-moves";
import { readChaptersMoved } from "./chapters-moved";
import { commitPath } from "./commit-path";
import { computePath, getPathEffect } from "./compute-path";
import { keepShownLevel } from "./keep-shown-level";
import { passOwedCalls } from "./pass-owed-calls";
import { isVisiblePathChange, toPathChangeView } from "./path-change-view";
import { readDeepeningCard } from "./path-deepening-card";
import { isPathOperation } from "./path-operations";
import { asksClosedBaseChoice } from "./plan-bases";
import { toIsoDate } from "./plan-date";
import { type UnchangedPath, readUnchangedPath } from "./unchanged-path";

export type PathEditInput = {
  goalId: string;
  input: { operations: readonly PlanOperation[]; timeZone?: string | null };
};

export type PathEditRefusal = PlanOperationError | "retiredOperation";

type InvalidEdit = { error: PathEditRefusal; status: "invalid" };

async function evaluatePathEdit({
  context: given,
  operations,
  writes,
}: {
  context: PlanContext;
  operations: readonly PlanOperation[];
  writes: boolean;
}) {
  if (
    operations.length === 0 ||
    !operations.every((operation) => isPathOperation(operation, given.goal.kind))
  ) {
    return { error: "retiredOperation", status: "invalid" } as const;
  }

  const context = await keepShownLevel({ context: given, operations });

  assertPlanTargetDates({ context, operations });

  // A choice that held until a day that has passed changes nothing now: confirming it says so.
  const expired = operations.some(
    (operation) =>
      operation.kind === "setReview" &&
      operation.until !== null &&
      operation.until < toIsoDate(context.today),
  );

  if (expired) {
    return { error: "pastDate", status: "invalid" } as const;
  }

  const turns = operations.flatMap((operation) =>
    operation.kind === "addMockTurns" ? operation.turns : [],
  );

  const applied = await applyChangeOperations({ context, operations });

  if ("error" in applied) {
    return { error: applied.error, status: "invalid" } as const;
  }

  // Checked against the exam date the same change sets, so a new date can't let one into its rest.
  const refused =
    turns.length > 0
      ? await checkMockTurns({
          goal: context.goal,
          state: applied.state,
          today: context.today,
          turns,
        })
      : null;

  if (refused) {
    return { error: refused, status: "invalid" } as const;
  }

  const now = new Date();
  const before = await computePath({ context, now });

  if (asksClosedBaseChoice({ bases: before.bases, operations: applied.operations })) {
    return { error: "baseChoiceClosed", status: "invalid" } as const;
  }

  if (writes) {
    await ensureQuickBaseLessons({ goal: context.goal, state: applied.state });
  }

  const { operations: asked } = applied;

  const computed = await computePath({
    context: { ...context, items: passOwedCalls({ items: context.items, operations: asked }) },
    moving: getMovingChapters(asked),
    now,
    preview: !writes,
    state: applied.state,
  });

  const previousPath = before.built.items;

  const chapters = await readChaptersMoved({
    after: computed.built,
    before: before.built,
    operations: asked,
  });

  return {
    computed: {
      ...computed,
      effect: {
        ...getPathEffect({ built: computed.built, context, previousPath }),
        ...(chapters && { chapters }),
      },
    },
    operations: asked,
    status: "evaluated" as const,
    unchanged: readUnchangedPath({ after: computed, before, context, operations: asked }),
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
    preview: {
      effect: ready ? result.computed.effect : null,
      ready,
      unchanged: result.unchanged !== null,
    },
    status: "ready",
  };
}

async function commitPathEdit({
  context,
  edit,
  extraWrites,
  reason,
  source,
}: {
  context: PlanContext;
  edit: Extract<Awaited<ReturnType<typeof evaluatePathEdit>>, { status: "evaluated" }>;
  extraWrites?: Parameters<typeof commitPath>[0]["extraWrites"];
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
      await owePlanStartLessons({ db: tx, goalId: context.goal.id, userId: context.goal.userId });
    },
  });
}

export type AppliedEdit =
  | InvalidEdit
  | { change: PathChangeView; changeId: string; status: "applied" }
  | (UnchangedPath & { status: "unchanged" })
  | { status: "notFound" };

export async function applyPathEdit({
  context,
  extraWrites,
  operations,
  reason = "",
  source = "learner",
}: {
  context: PlanContext;
  extraWrites?: Parameters<typeof commitPath>[0]["extraWrites"];
  operations: readonly PlanOperation[];
  reason?: string;
  source?: string;
}): Promise<AppliedEdit> {
  const edit = await evaluatePathEdit({ context, operations, writes: true });

  if (edit.status !== "evaluated") {
    return edit;
  }

  if (edit.unchanged) {
    return { ...edit.unchanged, status: "unchanged" };
  }

  const changeId = await commitPathEdit({ context, edit, extraWrites, reason, source });

  if (!changeId) {
    return { status: "unchanged" };
  }

  trackPlanEdited({
    changeKind: edit.operations.map((operation) => operation.kind).join(","),
    goalId: context.goal.id,
    userId: context.goal.userId,
  });

  const change = await loadPathEditResult({ changeId, context });
  return change ? { change, changeId, status: "applied" } : { status: "notFound" };
}

export async function proposePathChange({
  answer,
  extraWrites,
  noticeId,
  goalId,
  operations,
  provenance = null,
  reason,
  source,
  timeZone,
}: {
  extraWrites?: Parameters<typeof savePlanProposal>[0]["extraWrites"];
  noticeId?: string | null;
  answer?: Omit<ProposalAnswer, "keepOfferSize">;
  goalId: string;
  operations: readonly PlanOperation[];
  provenance?: PlanChangeRecord["provenance"] | null;
  reason: string;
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

  return withPlanRetry(propose);
}

export async function loadPathEditResult({
  context,
  changeId,
}: {
  context: PlanContext;
  changeId: string;
}): Promise<PathChangeView | null> {
  const row = await readChangeWithUndo({ changeId, goalId: context.goal.id });

  return row && isVisiblePathChange(row, context)
    ? toPathChangeView({
        change: row,
        context: { ...context, plan: { ...context.plan, version: row.plan.version } },
        hasSnapshot: row.snapshot !== null,
      })
    : null;
}

export { evaluatePathEdit };
