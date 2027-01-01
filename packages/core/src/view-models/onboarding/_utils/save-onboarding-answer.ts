import { isDeepStrictEqual } from "node:util";
import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type UsageDecision } from "../../../entitlements/contract";
import { getAnswerTimeZone } from "../../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { refreshTestSummary } from "../../../learner/placement/_utils/test-sitting";
import { ensureGoalExamWords } from "../../../library/exams/words/ensure-exam-words";
import { loadSubmittedName } from "../../../library/exams/words/submitted-names";
import { type OnboardingMissionKey } from "../../../onboarding-missions/catalog";
import { settleOnboardingMissions } from "../../../onboarding-missions/settle-onboarding-missions";
import { getPlanState } from "../../../plans/_utils/plan-context";
import { fromIsoDate, toIsoDate } from "../../../plans/path/plan-date";
import { applyPlanOperations } from "../../../plans/path/plan-operations";
import { assertTargetDates } from "../../../plans/target-date-range";
import { getAnsweredQuestions, isPlanQuestion } from "../onboarding-steps";
import { settleExamChoices } from "./exam-choice-answer";
import { readEntryAnswer, saveSaidEntry } from "./exam-entry-answer";
import {
  type GoalAnswerInput,
  getCountryAnswerData,
  getDetailChanges,
  isInvalidGoalAnswer,
  withoutReplacedAnswer,
} from "./onboarding-answer-details";
import { loadReasonCardFocus } from "./reason-answer";
import { saveAnswerGoal } from "./save-answer-goal";

type OnboardingAnswerWrite =
  | Exclude<UsageDecision, { status: "allowed" }>
  | { finished?: OnboardingMissionKey[]; previousGoal?: Goal; status: "saved" }
  | { status: "invalid" }
  | { status: "notFound" };

/** Subjects picked on a level question shown before the exam's first words keep their old names. */
async function wordSubmittedSubjects({
  goal,
  input,
}: {
  goal: Goal;
  input: GoalAnswerInput;
}): Promise<GoalAnswerInput> {
  if (input.question !== "level" || !input.knownSubjects?.length || !goal.examBlueprintId) {
    return input;
  }

  const word = await loadSubmittedName({
    examBlueprintId: goal.examBlueprintId,
    language: goal.language,
  });

  return { ...input, knownSubjects: input.knownSubjects.map((subject) => word(subject)) };
}

/** Answering a question that shapes the plan takes back putting them off for lesson 1. */
function getAnswerData({
  answer,
  details,
  kind,
}: {
  answer: GoalAnswerInput;
  details: Record<string, unknown>;
  kind: Goal["kind"];
}) {
  return {
    ...getCountryAnswerData(answer),
    ...(isPlanQuestion({ goal: { details, kind }, step: answer.question }) && {
      questionsLaterAt: null,
    }),
  };
}

async function settleAnswer({ current, tx }: { current: Goal; tx: TransactionClient }) {
  await refreshTestSummary({ goalId: current.id, tx });
  return settleOnboardingMissions(tx, { userId: current.userId });
}

async function saveSaidAnswer({
  current,
  details,
  said,
  tx,
}: Parameters<typeof saveSaidEntry>[1] & { tx: TransactionClient }) {
  const decision = await saveSaidEntry(tx, { current, details, said });

  return decision?.status === "allowed"
    ? { ...(await settleAnswer({ current, tx })), previousGoal: current, status: "saved" as const }
    : unchanged(decision ?? { status: "saved" as const });
}

export async function saveAnswerInputs({
  goal,
  input,
}: {
  goal: Goal;
  input: GoalAnswerInput;
}): Promise<OnboardingAnswerWrite & { goalIds: string[] }> {
  if (isInvalidGoalAnswer({ current: goal, input })) {
    return { goalIds: [goal.id], status: "invalid" };
  }

  const { input: read, said } = await readEntryAnswer({ goal, input });

  await ensureGoalExamWords({
    examBlueprintId: said?.examBlueprintId ?? goal.examBlueprintId,
    language: goal.language,
  });

  const answer = await wordSubmittedSubjects({ goal, input: read });

  const result = await writeLearnerChange<OnboardingAnswerWrite>(
    { goalIds: [goal.id], planInputs: true, userId: goal.userId },
    async (tx) => {
      const current = await tx.query.goals.findFirst({
        where: { id: goal.id, userId: goal.userId },
        with: { plan: true },
      });

      if (!current) {
        return unchanged({ status: "notFound" });
      }

      if (isInvalidGoalAnswer({ current, input: answer })) {
        return unchanged({ status: "invalid" });
      }

      const details = isJsonObject(current.details) ? current.details : {};

      const state = getPlanState({
        goal: current,
        plan: current.plan ?? { graph: {}, settings: {} },
      });

      const today = getDateInTimeZone({
        date: new Date(),
        timeZone: getAnswerTimeZone({ goal: current }),
      });

      const targetDate = answer.question === "targetDate" ? answer.targetDate : undefined;

      if (targetDate && targetDate <= toIsoDate(today)) {
        return unchanged({ status: "invalid" });
      }

      assertTargetDates({
        latestOnly: true,
        targets: [{ current: state.goal.targetDate, path: ["targetDate"], targetDate }],
        today: toIsoDate(today),
      });

      const answeredDetails = {
        ...withoutReplacedAnswer({ details, input: answer }),
        ...getDetailChanges({
          cardFocus: await loadReasonCardFocus({ goal: current, input: answer, tx }),
          details,
          input: answer,
        }),
        answered: [...new Set([...getAnsweredQuestions(details), answer.question])],
      };

      if (said) {
        return saveSaidAnswer({ current, details: answeredDetails, said, tx });
      }

      const choices = await settleExamChoices({
        before: current,
        goal: { ...current, details: answeredDetails },
        input: answer,
        state,
        tx,
      });

      // Options the goal's exam doesn't offer come from a screen drawn before research moved the
      // goal to another notice: nothing is saved, and the steps returned ask again with its options.
      if (!choices) {
        return unchanged({ status: "saved" });
      }

      const applied = applyPlanOperations({ ...choices, goalKind: current.kind, today });

      if ("error" in applied) {
        return unchanged({ status: "invalid" });
      }

      const { changed: goalChanged, refused } = await saveAnswerGoal({
        current,
        data: {
          ...getAnswerData({ answer, details, kind: current.kind }),
          details: answeredDetails,
          ...(targetDate !== undefined && {
            targetDate: targetDate ? fromIsoDate(targetDate) : null,
          }),
        },
        input: answer,
        tx,
      });

      if (refused) {
        return unchanged(refused);
      }

      const settingsChanged =
        current.plan && !isDeepStrictEqual(applied.state.settings, state.settings);

      if (current.plan && settingsChanged) {
        foundRow(
          await tx
            .update(tables.plans)
            .set({ settings: applied.state.settings })
            .where(eq(tables.plans.id, current.plan.id))
            .returning({ id: tables.plans.id }),
        );
      }

      if (!goalChanged && !settingsChanged) {
        return unchanged({ status: "saved" });
      }

      return { ...(await settleAnswer({ current, tx })), previousGoal: current, status: "saved" };
    },
  );

  const changed = result.status === "saved" && result.previousGoal !== undefined;
  return { goalIds: changed ? [goal.id] : [], ...result };
}
