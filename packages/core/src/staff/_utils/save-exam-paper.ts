import "server-only";
import { DbNull } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { readExamPicks } from "../../exams/choices/exam-choices";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { refreshTestSummary } from "../../learner/placement/_utils/test-sitting";
import { toIsoDate } from "../../plans/planner/plan-calendar";

export function readExamName(details: unknown): string | null {
  return getString(details, "examName")?.trim() || null;
}

/** A learner who named one subject of an exam taken as separate papers prepares that paper. */
export function canTakePaper(examSubjects: readonly string[]): boolean {
  return examSubjects.length === 1;
}

/**
 * Names the paper as the goal's whole exam, as onboarding now stores it, and owes the research
 * that finds the paper's own notice, the rebuild that waits for it and the paper's warm-up deck.
 * Finished lessons stay.
 */
export async function saveExamPaper({
  goalId,
  paper,
  userId,
}: {
  goalId: string;
  paper: string;
  userId: string;
}): Promise<"applied" | "invalid" | "unchanged"> {
  return writeLearnerChange<"applied", "invalid" | "unchanged">(
    { goalIds: [goalId], planInputs: true, userId },
    async (tx) => {
      const goal = await tx.goal.findFirst({
        select: { details: true, plan: { select: { id: true, settings: true } }, targetDate: true },
        where: { id: goalId, kind: "exam", status: "active" },
      });

      const details = isJsonObject(goal?.details) ? goal.details : {};
      const settings = isJsonObject(goal?.plan?.settings) ? goal.plan.settings : {};

      if (readExamName(details) === paper) {
        return unchanged("unchanged");
      }

      if (!goal?.plan || !canTakePaper(readExamPicks(settings).examSubjects)) {
        return unchanged("invalid");
      }

      const { examSubjects: _wholeExam, noticeDate, ...paperSettings } = settings;

      // A day the old notice set belongs to the whole exam; one the learner gave stays.
      const fromNotice = goal.targetDate !== null && toIsoDate(goal.targetDate) === noticeDate;

      await tx.goal.update({
        data: {
          details: { ...details, examName: paper },
          examBlueprintId: null,
          openingLessonId: null,
          ...(fromNotice && { targetDate: null }),
          openingSkill: DbNull,
          warmUpId: null,
        },
        where: { id: goalId },
      });

      await tx.plan.update({
        data: { settings: { ...paperSettings, noticeDate: null } },
        where: { id: goal.plan.id },
      });

      await refreshTestSummary({ goalId, tx });

      await oweFollowUps({
        db: tx,
        followUps: [
          { input: { goalId }, kind: "researchGoal" },
          { input: { goalId }, kind: "rebuildGoalCurriculum" },
          { input: { goalId }, kind: "prepareGoalWarmUp" },
        ],
        userId,
      });

      return "applied";
    },
  );
}
