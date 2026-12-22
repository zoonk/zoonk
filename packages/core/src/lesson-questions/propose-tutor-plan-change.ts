import "server-only";
import {
  type PlanChangeEntryResult,
  type PlanChangeRequest,
} from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { toProvenanceData } from "../library/_utils/library-rows";
import { isPlanReady } from "../plans/_utils/apply-plan-change";
import { type PlanChangeCaution, findChangeCautions } from "../plans/_utils/change-cautions";
import { type PlannedTopic } from "../plans/_utils/deepen-request";
import { describePlanOperation } from "../plans/_utils/describe-plan-operation";
import { findOwnedPlan, loadPlanChangeView } from "../plans/_utils/owned-plan";
import { type PlanContext } from "../plans/_utils/plan-context";
import { resolvePlanRequests } from "../plans/_utils/plan-requests";
import { proposePathChange } from "../plans/path/edit-path";
import { isPathOperation } from "../plans/path/path-operations";
import { type PlanOperationError } from "../plans/path/plan-operations";
import { type PlanOperation } from "../plans/plan-contract";
import { type PlanChangeView } from "../plans/plan-view-contract";
import { findAnsweringQuestion } from "./_utils/answering-question";
import { type AnsweringQuestion, loadTutorDeepenInput } from "./_utils/tutor-deepen-input";

/** Each change the buddy asked for, answered: on the card, or why not. */
type LeftOut = { entries: PlanChangeEntryResult[] };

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
      plannedTopic?: PlannedTopic;
      reason: "alreadyIn" | "cantMove";
      status: "unchanged";
    })
  | (Partial<LeftOut> & { status: "notUnderstood" })
  | { status: "notFound" | "notReady" | "unauthorized" };

async function proposeForGoal({
  answering,
  questionId,
  requests,
  revision,
}: {
  answering: AnsweringQuestion;
  questionId: string;
  requests: readonly PlanChangeRequest[];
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

  const resolved = await resolvePlanRequests({ ...input, context: owned.context, requests });

  const { entries, operations, plannedTopic } = resolved;
  const deepening = operations.some((operation) => operation.kind === "deepenTopic");

  if (operations.length === 0) {
    return plannedTopic
      ? { entries, plannedTopic, reason: "alreadyIn", status: "unchanged" }
      : { entries, status: "notUnderstood" };
  }

  const result = await proposePathChange({
    answer: {
      questionId,
      replaces: resolved.revises === undefined ? undefined : input.open?.id,
      revision,
    },
    goalId: owned.context.goal.id,
    operations,
    provenance: resolved.provenance ? toProvenanceData(resolved.provenance) : null,
    reason: operations
      .flatMap((operation) =>
        isPathOperation(operation, owned.context.goal.kind)
          ? [describePlanOperation(operation)]
          : [],
      )
      .join("; "),
    source: "planEdit",
  });

  if (result.status === "unchanged") {
    return {
      entries: entries.map((entry) =>
        entry.result === "included" ? { ...entry, result: "alreadySet" } : entry,
      ),
      reason: deepening ? "cantMove" : "alreadyIn",
      status: "unchanged",
    };
  }

  if (result.status === "invalid") {
    const { error } = result;

    return error === "retiredOperation"
      ? { entries, status: "notUnderstood" }
      : { entries, error, status: "invalid" };
  }

  if (result.status === "proposed") {
    return { ...result, entries, goal: owned.context.goal, operations };
  }

  return { status: "notFound" };
}

/** Only the claimed answer may propose changes to its saved goal; never applies them. The learner must confirm, after seeing cautions. */
export async function proposeTutorPlanChange({
  questionId,
  requests,
  revision,
}: {
  questionId: string;
  /** The buddy's changes, one per thing the learner asked, with references already resolved. */
  requests: readonly PlanChangeRequest[];
  revision: number;
}): Promise<TutorPlanChangeResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  if (!isUuid(questionId) || requests.length === 0) {
    return { status: "notFound" };
  }

  const answering = await findAnsweringQuestion({ learner, questionId, revision });

  if (!answering) {
    return { status: "notFound" };
  }

  const proposed = await proposeForGoal({ answering, questionId, requests, revision });

  if (proposed.status !== "proposed") {
    return proposed;
  }

  const change = await loadPlanChangeView(proposed.changeId);

  const cautions = await findChangeCautions({
    goal: proposed.goal,
    operations: proposed.operations,
  });

  return {
    cautions,
    change,
    entries: proposed.entries,
    replaced: proposed.replaced,
    status: "proposed",
  };
}
