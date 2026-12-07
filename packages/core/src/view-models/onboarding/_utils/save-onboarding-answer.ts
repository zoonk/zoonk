import { isDeepStrictEqual } from "node:util";
import "server-only";
import { type Goal, type Plan, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { readExamPicks } from "../../../exams/choices/exam-choices";
import { getLeastDailyBudget, splitDailyBudget } from "../../../goals/daily-budget";
import { getAnswerTimeZone } from "../../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { refreshTestSummary } from "../../../learner/placement/_utils/test-sitting";
import { ensureGoalExamWords } from "../../../library/exams/words/ensure-exam-words";
import { loadSubmittedName } from "../../../library/exams/words/submitted-names";
import { getPlanState } from "../../../plans/_utils/plan-context";
import { type PlanOperation } from "../../../plans/plan-contract";
import { fromIsoDate, toIsoDate } from "../../../plans/planner/plan-calendar";
import { applyPlanOperations } from "../../../plans/planner/plan-operations";
import { type PlanSettings, type PlanState } from "../../../plans/planner/plan-state";
import { getScheduleOperations } from "../../../plans/planner/schedule-operations";
import { assertTargetDates } from "../../../plans/target-date-range";
import { getAnsweredQuestions } from "../onboarding-steps";
import { getExamChoiceOperations } from "./exam-choice-answer";
import {
  type GoalAnswerInput,
  getCountryAnswerData,
  getDetailChanges,
  hasGoalAnswer,
  isInvalidGoalAnswer,
  withoutReplacedAnswer,
} from "./onboarding-answer-details";
import { findOnboardingGoalIds } from "./onboarding-goals";
import { loadReasonCardFocus } from "./reason-answer";
import { saveAnswerGoal } from "./save-answer-goal";

/** Goals typed together share the day's time: the main one gets the bigger share. */
function shareMinutes({ goalIds, minutes }: { goalIds: string[]; minutes: number }) {
  const shares = splitDailyBudget({ budget: minutes, count: goalIds.length });
  return new Map(goalIds.map((id, index) => [id, shares[index] ?? minutes]));
}

function getAnswerSchedule({
  currentId,
  goalId,
  input,
  shares,
  weekends,
}: {
  currentId: string;
  goalId: string;
  input: GoalAnswerInput;
  shares: Map<string, number> | null;
  weekends: Map<string, number> | null;
}) {
  if (input.question === "schedule") {
    return {
      dailyMinutes: shares?.get(currentId),
      studyDays: input.studyDays,
      weekendMinutes: weekends?.get(currentId),
    };
  }

  return currentId === goalId && input.question === "targetDate"
    ? { targetDate: input.targetDate }
    : {};
}

async function saveAnswerSettings(
  tx: TransactionClient,
  {
    input,
    plan,
    previous,
    settings,
  }: { input: GoalAnswerInput; plan: Plan | null; previous: PlanSettings; settings: PlanSettings },
): Promise<boolean> {
  if (!plan) {
    return false;
  }

  const settingsChanged = !isDeepStrictEqual(settings, previous);
  const endsRoutine = input.question === "schedule" && plan.setupTasks.includes("routine");

  if (!settingsChanged && !endsRoutine) {
    return false;
  }

  await tx.plan.update({
    data: {
      ...(settingsChanged && { settings }),
      ...(endsRoutine && { setupTasks: plan.setupTasks.filter((task) => task !== "routine") }),
    },
    where: { id: plan.id },
  });

  return true;
}

/** `current` carries the details with this answer, so the words it adds can name an exam's option. */
async function getAnswerOperations({
  current,
  goalId,
  input,
  schedule,
  state,
  tx,
}: {
  current: Goal;
  goalId: string;
  input: GoalAnswerInput;
  schedule: Parameters<typeof getScheduleOperations>[0]["input"];
  state: PlanState;
  tx: TransactionClient;
}) {
  const operations: PlanOperation[] = getScheduleOperations({ input: schedule, state });

  if (current.id !== goalId) {
    return operations;
  }

  if (current.kind === "exam" && input.question === "schedule" && input.fullCourse !== undefined) {
    operations.push({ fullCourse: input.fullCourse, kind: "setFullCourse" });
  }

  const choices = await getExamChoiceOperations({ goal: current, input, state, tx });
  return choices && [...operations, ...choices];
}

type OnboardingAnswerWrite = { previousGoal?: Goal; status: "invalid" | "notFound" | "saved" };

/** Read under the write's lock: no goal to answer, or one that already holds this answer. */
function findStoppedAnswer({
  currentGoals,
  goalId,
  input,
  onlyIfMissing,
}: {
  currentGoals: (Goal & { plan: Plan | null })[];
  goalId: string;
  input: GoalAnswerInput;
  onlyIfMissing: boolean;
}): "notFound" | "saved" | null {
  const current = currentGoals.find(({ id }) => id === goalId);

  if (!current) {
    return "notFound";
  }

  const picked = readExamPicks(current.plan?.settings).examChoices;
  return onlyIfMissing && hasGoalAnswer({ current, input, picked }) ? "saved" : null;
}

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

/** `onlyIfMissing` saves nothing when the goal already holds an answer to the question. */
export async function saveAnswerInputs({
  goal,
  input,
  onlyIfMissing = false,
}: {
  goal: Goal;
  input: GoalAnswerInput;
  onlyIfMissing?: boolean;
}): Promise<
  | { goalIds: string[]; previousGoal?: Goal; status: "invalid" | "notFound" | "saved" }
  | { goals: number; minutes: number; status: "dayTooShort" }
> {
  if (isInvalidGoalAnswer({ current: goal, input })) {
    return { goalIds: [goal.id], status: "invalid" };
  }

  const goalIds = input.question === "schedule" ? await findOnboardingGoalIds(goal) : [goal.id];
  const least = getLeastDailyBudget(goalIds.length);

  if (
    input.question === "schedule" &&
    (input.dailyMinutes < least || (input.weekendMinutes ?? least) < least)
  ) {
    return { goals: goalIds.length, minutes: least, status: "dayTooShort" };
  }

  const shares =
    input.question === "schedule" ? shareMinutes({ goalIds, minutes: input.dailyMinutes }) : null;

  const weekends =
    input.question === "schedule" && input.weekendMinutes !== undefined
      ? shareMinutes({ goalIds, minutes: input.weekendMinutes })
      : null;

  await ensureGoalExamWords(goal);
  const answer = await wordSubmittedSubjects({ goal, input });
  const changedGoalIds: string[] = [];

  const saved = await writeLearnerChange<OnboardingAnswerWrite>(
    { goalIds, planInputs: true, userId: goal.userId },
    async (tx) => {
      const currentGoals = await tx.goal.findMany({
        include: { plan: true },
        where: { id: { in: goalIds }, userId: goal.userId },
      });

      const stopped = findStoppedAnswer({
        currentGoals,
        goalId: goal.id,
        input: answer,
        onlyIfMissing,
      });

      if (stopped) {
        return unchanged({ status: stopped });
      }

      for (const current of currentGoals) {
        if (isInvalidGoalAnswer({ current, input: answer })) {
          return unchanged({ status: "invalid" });
        }

        const own = current.id === goal.id;
        const details = isJsonObject(current.details) ? current.details : {};

        const state = getPlanState({
          goal: current,
          plan: current.plan ?? { graph: {}, settings: {} },
        });

        const timeZone = getAnswerTimeZone({
          goal: current,
          timeZone: answer.question === "schedule" ? answer.timeZone : undefined,
        });

        const today = getDateInTimeZone({ date: new Date(), timeZone });

        const schedule = getAnswerSchedule({
          currentId: current.id,
          goalId: goal.id,
          input: answer,
          shares,
          weekends,
        });

        // Unlike a plan change, onboarding can't keep a date that is gone: no plan can be made for it.
        if (schedule.targetDate && schedule.targetDate <= toIsoDate(today)) {
          return unchanged({ status: "invalid" });
        }

        assertTargetDates({
          latestOnly: true,
          targets: [
            {
              current: state.goal.targetDate,
              path: ["targetDate"],
              targetDate: schedule.targetDate,
            },
          ],
          today: toIsoDate(today),
        });

        const answeredDetails = {
          ...withoutReplacedAnswer({ details, input: answer }),
          ...getDetailChanges({
            cardFocus: own
              ? // oxlint-disable-next-line no-await-in-loop -- The card is read on the answer's transaction client.
                await loadReasonCardFocus({ goal: current, input: answer, tx })
              : undefined,
            details,
            input: answer,
          }),
          answered: [...new Set([...getAnsweredQuestions(details), answer.question])],
        };

        // oxlint-disable-next-line no-await-in-loop -- Choices are validated on the answer's transaction client.
        const operations = await getAnswerOperations({
          current: { ...current, details: answeredDetails },
          goalId: goal.id,
          input: answer,
          schedule,
          state,
          tx,
        });

        if (!operations) {
          return unchanged({ status: "invalid" });
        }

        const applied = applyPlanOperations({ goalKind: current.kind, operations, state, today });

        if ("error" in applied) {
          return unchanged({ status: "invalid" });
        }

        const data = {
          ...(own && getCountryAnswerData(answer)),
          dailyMinutes: applied.state.goal.dailyMinutes,
          ...(own && { details: answeredDetails }),
          targetDate: applied.state.goal.targetDate
            ? fromIsoDate(applied.state.goal.targetDate)
            : null,
          timezone:
            answer.question === "schedule"
              ? (answer.timeZone ?? current.timezone)
              : current.timezone,
        };

        // oxlint-disable-next-line no-await-in-loop -- Answers and their owed work share the transaction.
        const goalChanged = await saveAnswerGoal({ current, data, input: answer, own, tx });

        // oxlint-disable-next-line no-await-in-loop -- Shared answers commit on one transaction client.
        const settingsChanged = await saveAnswerSettings(tx, {
          input: answer,
          plan: current.plan,
          previous: state.settings,
          settings: applied.state.settings,
        });

        if (goalChanged || settingsChanged) {
          changedGoalIds.push(current.id);
          // oxlint-disable-next-line no-await-in-loop -- Shared answers commit on one transaction client.
          await refreshTestSummary({ goalId: current.id, tx });
        }
      }

      return changedGoalIds.length > 0
        ? { previousGoal: currentGoals.find((current) => current.id === goal.id), status: "saved" }
        : unchanged({ status: "saved" });
    },
  );

  return { goalIds: changedGoalIds, ...saved };
}
