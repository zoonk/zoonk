import "server-only";
import { type TransactionClient, and, found, jsonAt } from "@zoonk/db";
import {
  getProposedAreas,
  loadFocusOwnership,
} from "../../learner/placement/_utils/focus-proposal-facts";
import { readFocusTestRecord } from "../../learner/placement/focus-test-state";
import { isSameFocus } from "../../learner/placement/focus-test-summary";
import { FOCUS_TEST_SOURCE } from "../../plans/plan-change-sources";
import { type PlanOperation } from "../plan-contract";
import { type StoredPlanChangePayload } from "./plan-change-payload";
import { type PlanContext } from "./plan-context";
import { writePlanMetadata } from "./plan-metadata-write";
import { replaceWaitingProposals } from "./replace-waiting-proposals";
import { type PlanChangeRecord } from "./replan";

export type ProposalAnswer = {
  keepOfferSize: boolean;
  questionId: string;
  replaces?: string;
  revision: number;
};

async function loadProposalAnswer({
  answer,
  context,
  tx,
}: {
  answer: Omit<ProposalAnswer, "keepOfferSize">;
  context: PlanContext;
  tx: TransactionClient;
}) {
  const current = await tx.orm.public.LessonQuestion.where((row) =>
    and(
      row.generationRevision.eq(answer.revision),
      row.goalId.eq(context.goal.id),
      row.id.eq(answer.questionId),
      row.status.eq("running"),
      row.thread.some((entry) => entry.userId.eq(context.goal.userId)),
    ),
  )
    .select("threadId")
    .first();

  if (!current || !answer.replaces) {
    return current;
  }

  const prior = await tx.orm.public.LessonQuestion.where((row) =>
    and(
      row.planChange.some((entry) => entry.planId.eq(context.plan.id)),
      row.threadId.eq(current.threadId),
    ),
  )
    .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
    .select("id")
    .include("planChange", (planChange) => planChange.select("id", "status"))
    .first();

  return prior?.planChange?.id === answer.replaces &&
    (prior.planChange.status === "proposed" || prior.planChange.status === "declined")
    ? current
    : null;
}

async function isPathFocusDue({
  context,
  payload,
  tx,
}: {
  context: PlanContext;
  payload: StoredPlanChangePayload;
  tx: TransactionClient;
}) {
  const goal = await tx.orm.public.Goal.where({ id: context.goal.id }).firstOrThrow();
  const areas = getProposedAreas(payload);
  const { focusAreas } = context.state.settings;

  if (!goal.planRevealedAt || areas.length === 0 || isSameFocus(focusAreas, areas)) {
    return false;
  }

  const { canSuggest } = await loadFocusOwnership({
    focusAreas,
    planId: context.plan.id,
    record: readFocusTestRecord(goal),
    tx,
  });

  if (!canSuggest) {
    return false;
  }

  const previous = await tx.orm.public.PlanChange.where((row, tools) =>
    and(
      jsonAt(tools, row.payload, ["source"]).eq(FOCUS_TEST_SOURCE),
      row.planId.eq(context.plan.id),
      row.status.in(["proposed", "declined", "undone"]),
    ),
  )
    .select("payload", "status")
    .all();

  return !previous.some(
    (change) =>
      change.status === "proposed" || isSameFocus(getProposedAreas(change.payload), areas),
  );
}

export async function savePlanProposal({
  answer,
  context,
  extraWrites,
  operations,
  payload,
  provenance,
  reason,
  source,
}: {
  answer?: Omit<ProposalAnswer, "keepOfferSize">;
  context: PlanContext;
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  operations: readonly PlanOperation[];
  payload: StoredPlanChangePayload;
  provenance: PlanChangeRecord["provenance"] | null;
  reason: string;
  source: string;
}) {
  return writePlanMetadata({
    context,
    write: async (tx) => {
      if (answer && !(await loadProposalAnswer({ answer, context, tx }))) {
        return null;
      }

      if (source === FOCUS_TEST_SOURCE && !(await isPathFocusDue({ context, payload, tx }))) {
        return null;
      }

      const deepen = operations.find((operation) => operation.kind === "deepenTopic");

      const created = await tx.orm.public.PlanChange.create({
        ...(deepen && { id: deepen.requestId }),
        kind: "edited",
        payload,
        planId: context.plan.id,
        reason,
        status: "proposed",
        ...provenance,
      });

      await extraWrites?.(tx);

      if (answer) {
        await found(
          tx.orm.public.LessonQuestion.where({ id: answer.questionId }).updateAll({
            planChangeId: created.id,
          }),
        );
      }

      const replacedId = answer?.replaces;

      if (replacedId) {
        await tx.orm.public.PlanChange.where((row) =>
          and(
            row.id.eq(replacedId),
            row.planId.eq(context.plan.id),
            row.status.in(["proposed", "declined"]),
          ),
        ).updateAndCount({ status: "replaced" });
      }

      const replaced = await replaceWaitingProposals({
        applied: false,
        except: created.id,
        operations,
        planId: context.plan.id,
        source,
        tx,
      });

      return {
        id: created.id,
        replaced: [...replaced, ...(answer?.replaces ? [answer.replaces] : [])],
      };
    },
  });
}
