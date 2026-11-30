import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { clearChangedTestFocus } from "../../learner/placement/_utils/focus-test-record";
import { type PlanOperation } from "../plan-contract";
import { getFocusTargets } from "../planner/focus-targets";
import { needsApproval } from "../planner/plan-effect";
import { type PlanChangeRefusal } from "../planner/plan-operations";
import { type PlanState } from "../planner/plan-state";
import { commitPlan } from "./commit-plan";
import { computeCheckedChange } from "./extra-offer";
import { followPlanToday } from "./follow-plan-today";
import { markPlanWrite } from "./mark-plan-write";
import { findUnfundedMove, hasMissingWeeklyMove } from "./missing-weekly-move";
import { findOfficialDate } from "./official-date-conflict";
import { applyChangeOperations } from "./part-areas";
import {
  type PlanChangePayload,
  type PlanChangeSource,
  toPlanChangePayload,
} from "./plan-change-payload";
import { type PlanContext } from "./plan-context";
import { writePlanMetadata } from "./plan-metadata-write";
import { getPlanPreviewBasis } from "./plan-preview-basis";
import { getGoalUpdate } from "./plan-unchanged";
import { ensureQuickBaseLessons } from "./quick-bases";
import { replaceWaitingProposals } from "./replace-waiting-proposals";
import { type ComputedChange, type PlanChangeRecord, revalidatePlanTags } from "./replan";
import { type ProposalAnswer, savePlanProposal } from "./save-plan-proposal";
import { getAskedAreas, getChangePlanning, removesFocusOnly } from "./steered-areas";
import { moveWeeklyBlock } from "./weekly-move-block";

type Provenance = NonNullable<PlanChangeRecord["provenance"]>;

export type AppliedChange =
  | { changeId: string; replaced?: string[]; status: "applied" | "proposed" }
  | PlanChangeRefusal;

export type UnchangedPlan = { minutes?: number; reason: UnchangedFocusReason; status: "unchanged" };

export type UnchangedFocusReason = "alreadyIn" | "cantMove";

function hasEveryLesson({
  areas,
  computed,
}: {
  areas: readonly string[];
  computed: ComputedChange["computed"];
}): boolean {
  const { graph, settings } = computed.state;
  const dropped = new Set(computed.built.droppedSkillIds);
  const targets = getFocusTargets({ areas, graph, settings });

  return targets.every((target) => [...target.skillIds].every((id) => !dropped.has(id)));
}

export function isPlanReady(context: Pick<PlanContext, "state">): boolean {
  return context.state.graph.skills.length > 0;
}

type ChangeRequest = {
  context: PlanContext;
  /** Writes owed because the plan changed, such as its lessons; a save that only stores the plan's settings skips them. */
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  followToday?: boolean;
  operations: readonly PlanOperation[];
  provenance?: Provenance | null;
  reason: string;
  source: PlanChangeSource;
  /** Writes that commit with the change however it's saved, such as the goal fields asked with it. */
  writesWithSave?: (tx: TransactionClient) => Promise<unknown>;
};

async function commitEdit({
  change: { bringsBackSetAside, computed, effect },
  context,
  extraWrites,
  followToday = false,
  operations,
  provenance = null,
  reason,
  source,
  writesWithSave,
}: ChangeRequest & { change: ComputedChange }): Promise<AppliedChange> {
  let replaced: string[] = [];

  const changeId = await commitPlan({
    change: {
      kind: "edited",
      payload: toPlanChangePayload({ effect, operations: [...operations], source }),
      provenance,
      reason,
      status: "applied",
    },
    changeDay: moveWeeklyBlock({ context, operations }),
    computed,
    context,
    extraWrites: async (tx) => {
      await writesWithSave?.(tx);
      await extraWrites?.(tx);

      replaced = await replaceWaitingProposals({
        applied: true,
        operations,
        planId: context.plan.id,
        source,
        tx,
      });
    },
    phaseDates: {
      ...getChangePlanning(operations),
      pace: "saved",
      planning: {
        ...getChangePlanning(operations),
        bringBackSetAside: bringsBackSetAside,
        state: computed.state,
      },
    },
    replacement: { applied: true, operations, source },
  });

  if (followToday) {
    await followPlanToday({ changeId, context });
  }

  return { changeId: changeId ?? "", replaced, status: "applied" };
}

type SaveRequest = Pick<ChangeRequest, "context" | "operations" | "source" | "writesWithSave">;

async function savePlanState({
  context,
  operations,
  source,
  state,
  writesWithSave,
}: SaveRequest & { state: PlanState }) {
  await writePlanMetadata({
    context,
    write: async (tx) => {
      await markPlanWrite(tx, context.plan);

      const goalUpdate = getGoalUpdate({ context, state });

      if (goalUpdate) {
        await tx.goal.update({ data: goalUpdate, where: { id: context.goal.id } });
      }

      await tx.plan.update({ data: { settings: state.settings }, where: { id: context.plan.id } });
      await clearChangedTestFocus({ areas: state.settings.focusAreas, goal: context.goal, tx });

      await replaceWaitingProposals({
        applied: false,
        operations,
        planId: context.plan.id,
        source,
        tx,
      });

      await writesWithSave?.(tx);
    },
  });
}

async function computeRequest(
  request: SaveRequest,
): Promise<
  { change: ComputedChange; status: "computed" } | PlanChangeRefusal | { status: "saved" }
> {
  const { context, operations } = request;
  const result = await applyChangeOperations({ context, operations });

  if ("error" in result) {
    return { error: result.error, status: "invalid" };
  }

  if (!isPlanReady(context)) {
    if (
      operations.some(
        (operation) => operation.kind === "setExtras" && operation.skillIds.length > 0,
      )
    ) {
      return { error: "extraUnavailable", status: "invalid" };
    }

    await savePlanState({ ...request, state: result.state });
    revalidatePlanTags(context.goal.userId);
    return { status: "saved" };
  }

  await ensureQuickBaseLessons(result.state.settings);

  const change = await computeCheckedChange({
    context,
    operations: result.operations,
    state: result.state,
  });

  if ("error" in change) {
    return { ...change, status: "invalid" };
  }

  if (hasMissingWeeklyMove({ items: change.computed.built.items, operations })) {
    const unfundedMove = findUnfundedMove({
      items: context.items,
      operations,
      unfunded: change.computed.built.mocks.unfundedMocks,
    });

    return unfundedMove
      ? { error: "unfundedMove", status: "invalid", unfundedMove }
      : { error: "badMove", status: "invalid" };
  }

  if (change.unchanged && operations.every((operation) => operation.kind === "setBaseChoices")) {
    await savePlanState({ ...request, state: result.state });
    revalidatePlanTags(context.goal.userId);
    return { status: "saved" };
  }

  return { change, status: "computed" };
}

export async function applyChangeNow(
  request: ChangeRequest,
): Promise<AppliedChange | { status: "saved" }> {
  const computed = await computeRequest(request);

  if (computed.status !== "computed") {
    return computed;
  }

  return commitEdit({ ...request, change: computed.change });
}

export async function applySteeringNow(
  request: ChangeRequest,
): Promise<
  AppliedChange | { status: "saved" } | { reason: UnchangedFocusReason; status: "unchanged" }
> {
  const computed = await computeRequest(request);

  if (computed.status !== "computed") {
    return computed;
  }

  const { change } = computed;
  const focusOnly = request.operations.every((operation) => operation.kind === "focusAreas");

  const { context, operations } = request;
  const focused = context.state.settings.focusAreas;

  // Taking a focus back is the learner's to make even when no lesson moves.
  if (focusOnly && change.unchanged && removesFocusOnly({ focused, operations })) {
    await savePlanState({ ...request, state: change.computed.state });
    revalidatePlanTags(context.goal.userId);
    return { status: "saved" };
  }

  if (focusOnly ? change.unchanged : change.contradicts) {
    const areas = getAskedAreas({ focused, operations });
    const allIn = hasEveryLesson({ areas, computed: change.computed });

    return { reason: allIn ? "alreadyIn" : "cantMove", status: "unchanged" };
  }

  return commitEdit({ ...request, change });
}

export async function proposeChange({
  answer,
  approval = "whenLarge",
  context,
  extraWrites,
  noticeId = null,
  operations,
  payload,
  provenance = null,
  reason,
  source,
}: Omit<ChangeRequest, "writesWithSave"> & {
  answer?: ProposalAnswer;
  approval?: "always" | "whenLarge";
  noticeId?: string | null;
  payload?: Pick<PlanChangePayload, "releaseId">;
}): Promise<AppliedChange | UnchangedPlan | { status: "notDue" | "saved" }> {
  const result = await applyChangeOperations({ context, operations });

  if ("error" in result) {
    return { error: result.error, status: "invalid" };
  }

  if (!isPlanReady(context)) {
    return applyChangeNow({ context, extraWrites, operations, provenance, reason, source });
  }

  await ensureQuickBaseLessons(result.state.settings);

  const deepening = operations.some((operation) => operation.kind === "deepenTopic");

  const [change, officialDate] = await Promise.all([
    computeCheckedChange({
      allowDeepeningShrink: !answer?.keepOfferSize,
      context,
      operations: result.operations,
      state: result.state,
      suggestDeepeningMinutes: deepening,
    }),
    findOfficialDate({ context, operations }),
  ]);

  if ("error" in change) {
    return { ...change, status: "invalid" };
  }

  if (change.unchanged) {
    if (deepening) {
      return { minutes: change.suggestedMinutes, reason: "cantMove", status: "unchanged" };
    }

    const areas = getAskedAreas({ focused: context.state.settings.focusAreas, operations });

    return {
      reason: hasEveryLesson({ areas, computed: change.computed }) ? "alreadyIn" : "cantMove",
      status: "unchanged",
    };
  }

  if (approval === "whenLarge" && !deepening && !officialDate && !needsApproval(change.effect)) {
    return commitEdit({ change, context, extraWrites, operations, provenance, reason, source });
  }

  const proposedOperations = change.operation ? [change.operation] : [...operations];

  const proposal = await savePlanProposal({
    answer,
    context,
    extraWrites,
    operations: proposedOperations,
    payload: toPlanChangePayload({
      ...payload,
      ...(change.deepen && { deepen: change.deepen }),
      effect: change.effect,
      noticeId,
      officialDate,
      operations: proposedOperations,
      previewBasis: getPlanPreviewBasis(context),
      source,
    }),
    provenance,
    reason,
    source,
  });

  if (!proposal) {
    return { status: "notDue" };
  }

  revalidatePlanTags(context.goal.userId);

  return { changeId: proposal.id, replaced: proposal.replaced, status: "proposed" };
}
