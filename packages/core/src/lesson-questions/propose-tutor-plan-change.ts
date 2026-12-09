import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { toProvenanceData } from "../library/_utils/library-rows";
import { type UnchangedFocusReason, isPlanReady } from "../plans/_utils/apply-plan-change";
import { type PlanChangeCaution, findChangeCautions } from "../plans/_utils/change-cautions";
import { type PlannedTopic } from "../plans/_utils/deepen-request";
import { findOwnedPlan, loadPlanChangeView } from "../plans/_utils/owned-plan";
import { type PlanContext } from "../plans/_utils/plan-context";
import { interpretPlanWords } from "../plans/_utils/plan-words";
import { type PlanOperation } from "../plans/plan-contract";
import { type PlanChangeView } from "../plans/plan-view-contract";
import { type PlanOperationError } from "../plans/planner/plan-operations";
import { proposePathChange } from "../plans/propose-plan-change";
import { getSession } from "../users/get-session";
import { findAnsweringQuestion } from "./_utils/answering-question";
import { type AnsweringQuestion, loadTutorDeepenInput } from "./_utils/tutor-deepen-input";

/** Requests the card does not cover, which the buddy answers separately. */
type LeftOut = { leftOut: string[] };

export type TutorPlanChangeResult =
  | (LeftOut & {
      /** Explain these costs before the learner applies the change. */
      cautions: PlanChangeCaution[];
      change: PlanChangeView;
      /** Ids of earlier proposals superseded by this one. */
      replaced: string[];
      status: "proposed";
    })
  | (LeftOut & { error: PlanOperationError; status: "invalid" })
  | (LeftOut & {
      date?: string;
      minutes?: number;
      plannedTopic?: PlannedTopic;
      reason: UnchangedFocusReason;
      status: "unchanged";
    })
  | { status: "notFound" | "notReady" | "notUnderstood" | "unauthorized" };

async function proposeForGoal({
  answering,
  questionId,
  request,
  revision,
}: {
  answering: AnsweringQuestion;
  questionId: string;
  request: string;
  revision: number;
}): Promise<
  | Exclude<TutorPlanChangeResult, { status: "proposed" }>
  | (LeftOut & {
      changeId: string;
      goal: PlanContext["goal"];
      operations: PlanOperation[];
      replaced: string[];
      status: "proposed";
    })
> {
  const owned = await findOwnedPlan({ goalId: answering.goal.id });

  if (owned.status !== "ready") {
    return owned;
  }

  if (!isPlanReady(owned.context)) {
    return { status: "notReady" };
  }

  const input = await loadTutorDeepenInput({ answering, context: owned.context });

  const { data, provenance } = await interpretPlanWords({
    ...input,
    context: owned.context,
    text: request,
  });

  const deepening = data.operations.some((operation) => operation.kind === "deepenTopic");

  if (!data.understood) {
    return data.plannedTopic
      ? {
          leftOut: data.leftOut,
          plannedTopic: data.plannedTopic,
          reason: "alreadyIn",
          status: "unchanged",
        }
      : { status: "notUnderstood" };
  }

  const result = await proposePathChange({
    answer: {
      questionId,
      replaces: data.revises === undefined ? undefined : input.open?.id,
      revision,
    },
    goalId: owned.context.goal.id,
    operations: data.operations,
    provenance: toProvenanceData(provenance),
    reason: data.summary,
    source: "planEdit",
  });

  const { leftOut } = data;

  if (result.status === "unchanged") {
    return { leftOut, reason: deepening ? "cantMove" : "alreadyIn", status: "unchanged" };
  }

  if (result.status === "invalid") {
    const { error } = result;

    return error === "retiredOperation"
      ? { status: "notUnderstood" }
      : { error, leftOut, status: "invalid" };
  }

  if (result.status === "proposed") {
    return { ...result, goal: owned.context.goal, leftOut, operations: data.operations };
  }

  return { status: "notFound" };
}

/** Only the claimed answer may propose changes to its saved goal; never applies them. The learner must confirm, after seeing cautions. */
export async function proposeTutorPlanChange({
  questionId,
  request,
  revision,
}: {
  questionId: string;
  /** Self-contained learner words; resolve references such as that or the same before calling. */
  request: string;
  revision: number;
}): Promise<TutorPlanChangeResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const text = request.trim();

  if (!isUuid(questionId) || !text) {
    return { status: "notFound" };
  }

  const answering = await findAnsweringQuestion({ questionId, revision, userId: session.user.id });

  if (!answering) {
    return { status: "notFound" };
  }

  const proposed = await proposeForGoal({ answering, questionId, request: text, revision });

  if (proposed.status !== "proposed") {
    return proposed;
  }

  const change = await loadPlanChangeView(proposed.changeId);

  const cautions = await findChangeCautions({
    effect: change.effect,
    goal: proposed.goal,
    operations: proposed.operations,
  });

  return {
    cautions,
    change,
    leftOut: proposed.leftOut,
    replaced: proposed.replaced,
    status: "proposed",
  };
}
