import "server-only";
import { type Goal, db } from "@zoonk/db";
import { daysBetweenIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { loadGoalDateKind } from "../../../exams/_utils/goal-date-estimate";
import { followsCourse } from "../../../goals/_utils/follows-course";
import { type loadGoalCountryViews } from "../../../goals/_utils/goal-country-views";
import { getGoalLanguageFlag } from "../../../goals/_utils/goal-language-flag";
import { getGoalRegionChoices } from "../../../goals/_utils/goal-region";
import { type PlanNextFacts } from "../../../goals/_utils/plan-next-facts";
import {
  type ReadingScripts,
  getReaderScriptView,
} from "../../../language/reading-script/_utils/reader-script";
import { WITH_EXAM, toExamReading } from "../../../library/exams/exam-reading";
import { loadGoalEntry } from "../../../library/exams/goal-entry";
import { toLearnerBlueprint } from "../../../library/exams/words/learner-exam";
import { toIsoDate } from "../../../plans/path/plan-date";
import { isPlanRevealOwed } from "../../../view-models/onboarding/onboarding-steps";
import { getAnswerTimeZone } from "../../_utils/owned-goal";
import { type LearnerSummaryCompany, type LearnerSummaryGoal } from "../learner-summary-contract";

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
  companies,
  countries,
  now,
  nextFacts,
  scripts,
  startIds,
}: {
  activeGoalId: string | null;
  /** By goal. */
  companies: ReadonlyMap<string, LearnerSummaryCompany>;
  countries: Awaited<ReturnType<typeof loadGoalCountryViews>>;
  now: Date;
  nextFacts: readonly PlanNextFacts[];
  scripts: ReadingScripts;
  /** The courses whose start opens each goal. */
  startIds: ReadonlyMap<string, string[]>;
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
      ? await db.query.examBlueprints.findMany({
          where: { id: { in: [...blueprintIds] } },
          with: WITH_EXAM,
        })
      : [];

  const byId = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));

  const nextByGoal = new Map(nextFacts.map((facts) => [facts.goalId, facts]));

  return Promise.all(
    countries
      .filter(({ goal }) => goal.status !== "archived")
      .toSorted((a, b) => Number(b.goal.id === activeGoalId) - Number(a.goal.id === activeGoalId))
      .map(async ({ audience, countries: countryView, goal, rebuild }) => {
        const next = followsCourse(goal) ? nextByGoal.get(goal.id) : undefined;

        const row = goal.examBlueprintId ? byId.get(goal.examBlueprintId) : null;

        const blueprint = row
          ? await toLearnerBlueprint({ blueprint: toExamReading(row), language: goal.language })
          : null;

        const [dateKind, entry] = await Promise.all([
          loadGoalDateKind(goal, blueprint),
          blueprint && loadGoalEntry({ goalId: goal.id, reading: blueprint }),
        ]);

        const targetDate = goal.targetDate ? toIsoDate(goal.targetDate) : null;
        const language = goal.kind === "language" ? goal.targetLanguage : null;
        const reader = getReaderScriptView({ language, scripts, userLanguage: goal.language });

        return {
          ...countryView,
          ...reader,
          audience,
          company: companies.get(goal.id) ?? null,
          courseChapterId: next?.nextChapterId ?? null,
          courseId: followsCourse(goal) ? goal.primaryCourseId : null,
          courseLevel: next?.nextLevel ?? null,
          daysLeft: getDaysLeft({ goal, now, targetDate }),
          displayName: goal.displayName,
          examJob: entry?.name ?? null,
          examJobId: entry?.id ?? null,
          id: goal.id,
          isActive: goal.id === activeGoalId,
          isSettingUp: isPlanRevealOwed(goal),
          kind: goal.kind,
          language: goal.language,
          languageFlag: getGoalLanguageFlag(goal),
          rebuild,
          regionChoices: getGoalRegionChoices(goal),
          startCourseIds: startIds.get(goal.id) ?? [],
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
