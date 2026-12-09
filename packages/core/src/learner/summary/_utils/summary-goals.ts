import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { daysBetweenIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { loadGoalDateKind } from "../../../exams/_utils/goal-date-estimate";
import { followsCourse } from "../../../goals/_utils/follows-course";
import { type loadGoalCountryViews } from "../../../goals/_utils/goal-country-views";
import { getGoalLanguageFlag } from "../../../goals/_utils/goal-language-flag";
import { getGoalRegionChoices } from "../../../goals/_utils/goal-region";
import { type PlanPhaseFacts } from "../../../goals/_utils/plan-phase-facts";
import {
  type ReadingScripts,
  getReaderScriptView,
} from "../../../language/reading-script/_utils/reader-script";
import { toLearnerBlueprint } from "../../../library/exams/words/learner-exam";
import { toIsoDate } from "../../../plans/planner/plan-calendar";
import { isGoalPathSetupLeft } from "../../../view-models/onboarding/onboarding-steps";
import { getAnswerTimeZone } from "../../_utils/owned-goal";
import { type LearnerSummaryGoal } from "../learner-summary-contract";

function getDaysLeft({
  goal,
  now,
  targetDate,
}: {
  goal: Goal;
  now: Date;
  targetDate: string | null;
}): number | null {
  if (!targetDate) {
    return null;
  }

  const timeZone = getAnswerTimeZone({ goal });
  const daysLeft = daysBetweenIsoDays({ from: getIsoDay({ now, timeZone }), to: targetDate });
  return daysLeft >= 0 ? daysLeft : null;
}

export async function toSummaryGoals({
  activeGoalId,
  countries,
  now,
  phaseFacts,
  courseStarts,
  scripts,
}: {
  courseStarts: Map<string, string>;
  activeGoalId: string | null;
  countries: Awaited<ReturnType<typeof loadGoalCountryViews>>;
  now: Date;
  phaseFacts: readonly PlanPhaseFacts[];
  scripts: ReadingScripts;
}): Promise<LearnerSummaryGoal[]> {
  const blueprintIds = [
    ...new Set(
      countries.flatMap(({ goal }) =>
        goal.status !== "archived" && goal.kind === "exam" && goal.examBlueprintId
          ? [goal.examBlueprintId]
          : [],
      ),
    ),
  ];

  const blueprints =
    blueprintIds.length > 0
      ? await prisma.examBlueprint.findMany({ where: { id: { in: blueprintIds } } })
      : [];

  const byId = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));

  const phasesByGoal = new Map(phaseFacts.map((facts) => [facts.goalId, facts]));
  const startsByGoal = Map.groupBy(courseStarts, ([, goalId]) => goalId);

  return Promise.all(
    countries
      .filter(({ goal }) => goal.status !== "archived")
      .toSorted((a, b) => Number(b.goal.id === activeGoalId) - Number(a.goal.id === activeGoalId))
      .map(async ({ audience, countries: countryView, goal }) => {
        const next = followsCourse(goal) ? phasesByGoal.get(goal.id) : undefined;

        const row = goal.examBlueprintId ? byId.get(goal.examBlueprintId) : null;

        const blueprint = row
          ? await toLearnerBlueprint({ blueprint: row, language: goal.language })
          : null;

        const dateKind = await loadGoalDateKind(goal, blueprint);

        const targetDate = goal.targetDate ? toIsoDate(goal.targetDate) : null;
        const language = goal.kind === "language" ? goal.targetLanguage : null;
        const reader = getReaderScriptView({ language, scripts, userLanguage: goal.language });

        return {
          ...countryView,
          ...reader,
          audience,
          courseChapterId: next?.nextChapterId ?? null,
          courseId: followsCourse(goal) ? goal.primaryCourseId : null,
          courseLevel: next?.nextLevel ?? null,
          dailyMinutes: goal.dailyMinutes,
          daysLeft: getDaysLeft({ goal, now, targetDate }),
          displayName: goal.displayName,
          id: goal.id,
          isActive: goal.id === activeGoalId,
          isSettingUp: isGoalPathSetupLeft(goal),
          kind: goal.kind,
          language: goal.language,
          languageFlag: getGoalLanguageFlag(goal),
          regionChoices: getGoalRegionChoices(goal),
          startCourseIds: (startsByGoal.get(goal.id) ?? []).map(([id]) => id),
          status: goal.status,
          targetDate,
          targetDateEstimated: dateKind.estimated,
          targetLanguage: goal.targetLanguage,
          targetRegion: goal.targetRegion,
          title: inReadingScript({
            language: language ?? "",
            script: reader.readingScript,
            text: goal.title,
          }),
        };
      }),
  );
}
