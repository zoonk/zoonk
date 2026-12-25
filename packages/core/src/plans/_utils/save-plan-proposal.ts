import "server-only";
import { type TransactionClient, desc, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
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
  const current = await tx.query.lessonQuestions.findFirst({
    columns: { threadId: true },
    where: {
      generationRevision: answer.revision,
      goalId: context.goal.id,
      id: answer.questionId,
      status: "running",
      thread: { userId: context.goal.userId },
    },
  });

  if (!current || !answer.replaces) {
    return current;
  }

  const prior = await tx.query.lessonQuestions.findFirst({
    columns: {},
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { planChange: { planId: context.plan.id }, threadId: current.threadId },
    with: { planChange: { columns: { id: true, status: true } } },
  });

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
  const goal = foundRow(await tx.query.goals.findFirst({ where: { id: context.goal.id } }));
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

  const previous = await tx.query.planChanges.findMany({
    columns: { payload: true, status: true },
    where: {
      RAW: (row) => jsonAt(row.payload, ["source"]).eq(FOCUS_TEST_SOURCE),
      planId: context.plan.id,
      status: { in: ["proposed", "declined", "undone"] },
    },
  });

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

      const created = foundRow(
        await tx
          .insert(tables.planChanges)
          .values({
            ...(deepen && { id: deepen.requestId }),
            kind: "edited",
            payload,
            planId: context.plan.id,
            reason,
            status: "proposed",
            ...provenance,
          })
          .returning(),
      );

      await extraWrites?.(tx);

      if (answer) {
        foundRow(
          await tx
            .update(tables.lessonQuestions)
            .set({ planChangeId: created.id })
            .where(eq(tables.lessonQuestions.id, answer.questionId))
            .returning({ id: tables.lessonQuestions.id }),
        );
      }

      if (answer?.replaces) {
        await tx
          .update(tables.planChanges)
          .set({ status: "replaced" })
          .where(
            matching.planChanges({
              id: answer.replaces,
              planId: context.plan.id,
              status: { in: ["proposed", "declined"] },
            }),
          );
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
