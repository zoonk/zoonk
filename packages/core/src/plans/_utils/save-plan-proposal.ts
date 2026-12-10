import "server-only";
import { type TransactionClient } from "@zoonk/db";
import {
  getProposedAreas,
  loadFocusOwnership,
} from "../../learner/placement/_utils/focus-proposal-facts";
import { FOCUS_TEST_SOURCE } from "../../learner/placement/focus-test-contract";
import { readFocusTestRecord } from "../../learner/placement/focus-test-state";
import { isSameFocus } from "../../learner/placement/focus-test-summary";
import { BALANCED_LANGUAGE_SOURCE } from "../plan-change-contract";
import { type PlanOperation } from "../plan-contract";
import { isBalancedLanguageDue } from "./balanced-language-due";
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
  const current = await tx.lessonQuestion.findFirst({
    select: { threadId: true },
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

  const prior = await tx.lessonQuestion.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { planChange: { select: { id: true, status: true } } },
    where: { planChange: { planId: context.plan.id }, threadId: current.threadId },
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
  const goal = await tx.goal.findUniqueOrThrow({ where: { id: context.goal.id } });
  const areas = getProposedAreas(payload);
  const { focusAreas } = context.state.settings;

  if (!goal.planRevealedAt || areas.length === 0 || isSameFocus(focusAreas, areas)) {
    return false;
  }

  const { handPicked } = await loadFocusOwnership({
    focusAreas,
    planId: context.plan.id,
    record: readFocusTestRecord(goal),
    tx,
  });

  if (handPicked) {
    return false;
  }

  const previous = await tx.planChange.findMany({
    select: { payload: true, status: true },
    where: {
      payload: { equals: FOCUS_TEST_SOURCE, path: ["source"] },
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

      if (
        source === BALANCED_LANGUAGE_SOURCE &&
        !(await isBalancedLanguageDue({ db: tx, goal: context.goal, now: new Date() }))
      ) {
        return null;
      }

      const deepen = operations.find((operation) => operation.kind === "deepenTopic");

      const created = await tx.planChange.create({
        data: {
          ...(deepen && { id: deepen.requestId }),
          kind: "edited",
          payload,
          planId: context.plan.id,
          reason,
          status: "proposed",
          ...provenance,
        },
      });

      await extraWrites?.(tx);

      if (answer) {
        await tx.lessonQuestion.update({
          data: { planChangeId: created.id },
          where: { id: answer.questionId },
        });
      }

      if (answer?.replaces) {
        await tx.planChange.updateMany({
          data: { status: "replaced" },
          where: {
            id: answer.replaces,
            planId: context.plan.id,
            status: { in: ["proposed", "declined"] },
          },
        });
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
