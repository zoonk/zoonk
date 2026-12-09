import "server-only";
import { type PlanChange, prisma } from "@zoonk/db";
import { trackPlanEdited } from "../../analytics/track-plan-edited";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { oweGoalLessons } from "../../follow-ups/owe-goal-lessons";
import { keepTestFocus } from "../../learner/placement/_utils/focus-test-record";
import { FOCUS_TEST_SOURCE } from "../../learner/placement/focus-test-contract";
import { acceptAudience, findAudienceOperation } from "../_utils/audience-change";
import { proposesNoticeGraph } from "../_utils/notice-graph-proposal";
import { findOwnedPlan } from "../_utils/owned-plan";
import { parsePlanChangePayload, toPlanChangePayload } from "../_utils/plan-change-payload";
import { getPathQuote } from "../_utils/plan-change-quote";
import { canUndoChange } from "../_utils/plan-change-view";
import { type PlanContext } from "../_utils/plan-context";
import { writePlanMetadata } from "../_utils/plan-metadata-write";
import { savePlanSnapshot } from "../_utils/plan-snapshot";
import { replaceWaitingProposals } from "../_utils/replace-waiting-proposals";
import { revalidatePlanTags } from "../_utils/replan";
import { PlanConflictError, unlessPlanConflict, withPlanRetry } from "../plan-conflict";
import { type PlanChangeDecision } from "../plan-decision-contract";
import { commitPath } from "./commit-path";
import { evaluatePathEdit, loadPathEditResult } from "./edit-path";
import { type OnPathLessonStates } from "./open-lesson-states";
import { isPathOperation, isPathProposal } from "./path-operations";
import { undoPathChange } from "./undo-path-change";

type Input = {
  changeId: string;
  decision: PlanChangeDecision;
  goalId: string;
  onLessonStates?: OnPathLessonStates;
  trackAnalytics?: boolean;
};

async function acceptChange({
  change,
  context,
  onLessonStates,
  quote,
}: {
  change: PlanChange;
  context: PlanContext;
  onLessonStates?: OnPathLessonStates;
  quote: string | null;
}) {
  const payload = parsePlanChangePayload(change.payload);

  if (proposesNoticeGraph(payload.operations)) {
    return { status: "conflict" as const };
  }

  const edit = await evaluatePathEdit({ context, operations: payload.operations, writes: false });

  if (edit.status === "invalid") {
    return edit;
  }

  const currentQuote = getPathQuote(payload.pathEffect);
  const freshQuote = getPathQuote(edit.computed.effect);

  if (!currentQuote || currentQuote !== freshQuote || quote !== currentQuote) {
    await writePlanMetadata({
      context,
      write: (tx) =>
        tx.planChange.updateMany({
          data: { payload: toPlanChangePayload({ ...payload, pathEffect: edit.computed.effect }) },
          where: { id: change.id, status: "proposed" },
        }),
    });

    return null;
  }

  const prepared = await evaluatePathEdit({
    context,
    operations: payload.operations,
    writes: true,
  });

  if (prepared.status === "invalid") {
    return prepared;
  }

  await commitPath({
    computed: prepared.computed,
    context,
    extraWrites: async (tx) => {
      const { count } = await tx.planChange.updateMany({
        data: {
          payload: toPlanChangePayload({
            ...payload,
            fromProposal: true,
            pathEffect: prepared.computed.effect,
            versionAfter: context.plan.version + 1,
          }),
          status: "applied",
        },
        where: { id: change.id, status: "proposed" },
      });

      if (count === 0) {
        throw new PlanConflictError();
      }

      await savePlanSnapshot({ changeId: change.id, context, tx });

      await replaceWaitingProposals({
        applied: true,
        except: change.id,
        operations: prepared.operations,
        planId: context.plan.id,
        source: payload.source,
        tx,
      });

      const { id: goalId, userId } = context.goal;
      const deepen = prepared.operations.find((operation) => operation.kind === "deepenTopic");

      if (deepen?.write) {
        await oweFollowUps({
          db: tx,
          followUps: [{ input: { deepeningChangeId: change.id, goalId }, kind: "writeLesson" }],
          userId,
        });
      } else if (!deepen) {
        await oweGoalLessons({ db: tx, goalId, userId });
      }

      if (payload.source === FOCUS_TEST_SOURCE) {
        await keepTestFocus({
          areas: prepared.computed.state.settings.focusAreas,
          goalId,
          tx,
          userId,
        });
      }
    },
    onLessonStates,
  });

  return null;
}

async function answerPathChange({
  change,
  context,
  decision,
  onLessonStates,
}: {
  change: PlanChange;
  context: PlanContext;
  decision: PlanChangeDecision;
  onLessonStates?: OnPathLessonStates;
}) {
  const payload = parsePlanChangePayload(change.payload);
  const goalKind = context.goal.kind;

  if (decision.status === "undone") {
    const undoable =
      payload.operations.length === 0
        ? change.kind === "testedOut" || change.kind === "relearn"
        : payload.operations.some((operation) => isPathOperation(operation, goalKind));

    if (!undoable) {
      return { status: "gone" as const };
    }

    if ((payload.versionAfter ?? 0) > context.plan.version) {
      throw new PlanConflictError();
    }

    return canUndoChange({ change, planVersion: context.plan.version }) &&
      (await undoPathChange({ change, context, onLessonStates }))
      ? null
      : { status: "conflict" as const };
  }

  if (
    change.status !== "proposed" ||
    !isPathProposal({ goalKind, kind: change.kind, operations: payload.operations })
  ) {
    return { status: "gone" as const };
  }

  if (decision.status === "applied") {
    const audience = findAudienceOperation(payload.operations);

    return audience
      ? acceptAudience({ audience: audience.audience, change, context })
      : acceptChange({ change, context, onLessonStates, quote: decision.quote });
  }

  const { count } = await prisma.planChange.updateMany({
    data: { status: "declined" },
    where: { id: change.id, status: "proposed" },
  });

  return count === 0 ? { status: "gone" as const } : null;
}

export async function decidePathChange({
  changeId,
  decision,
  goalId,
  onLessonStates,
  trackAnalytics = true,
}: Input) {
  const result = await unlessPlanConflict(() =>
    withPlanRetry(async () => {
      const owned = await findOwnedPlan({ goalId, timeZone: decision.timeZone });

      if (owned.status !== "ready") {
        return owned;
      }

      const { context } = owned;

      const change = await prisma.planChange.findFirst({
        where: { id: changeId, planId: context.plan.id },
      });

      if (!change) {
        return { status: "notFound" as const };
      }

      const outcome = await answerPathChange({ change, context, decision, onLessonStates });

      // A withdrawn proposal is answered with the change as it now stands.
      if (outcome && outcome.status !== "withdrawn") {
        return outcome;
      }

      revalidatePlanTags(context.goal.userId);

      const view = await loadPathEditResult({ changeId, context, readLatest: true });

      if (trackAnalytics && view && view.status !== change.status) {
        trackPlanEdited({
          changeKind: decision.status === "undone" ? `today:undo:${change.kind}` : "today:proposal",
          goalId,
          userId: context.goal.userId,
        });
      }

      return view ? { change: view, status: "updated" as const } : { status: "notFound" as const };
    }),
  );

  return result ?? { status: "conflict" as const };
}
