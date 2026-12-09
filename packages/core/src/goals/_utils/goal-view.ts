import { type Goal, type TransactionClient, type UserLearningProfile, prisma } from "@zoonk/db";
import "server-only";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { type findActiveSubscription } from "../../auth/subscription";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import {
  type ReadingScripts,
  getReaderScriptView,
  loadReadingScripts,
} from "../../language/reading-script/_utils/reader-script";
import { countLessonProgress } from "../../plans/_utils/work-progress";
import { getWeekdayMinutes, toIsoDate } from "../../plans/planner/plan-calendar";
import { parsePlanPhases, parsePlanSettings } from "../../plans/planner/plan-state";
import { type GoalCountryFields } from "../country-contract";
import { type GoalPathView, type GoalView } from "../goal-contract";
import { type loadRecentCountries } from "./country-suggestions";
import { loadGoalCountryViews } from "./goal-country-views";
import { getGoalLanguageFlag } from "./goal-language-flag";
import { getGoalRegionChoices } from "./goal-region";
import {
  type PlanPhaseFacts,
  getCurrentPhaseFromFacts,
  loadPlanPhaseFacts,
} from "./plan-phase-facts";

type PlanRow = { goalId: string; id: string; phases: unknown; settings: unknown };

function getStudyDays({ dailyMinutes, settings }: { dailyMinutes: number; settings: unknown }) {
  const { weekdayMinutes } = parsePlanSettings(settings);

  return Array.from({ length: DAYS_PER_WEEK }, (_, weekday) => weekday).filter(
    (weekday) => getWeekdayMinutes({ calendar: { dailyMinutes, weekdayMinutes }, weekday }) > 0,
  );
}

async function loadChallengeRequirements(
  facts: readonly PlanPhaseFacts[],
  readSubscription?: typeof findActiveSubscription,
) {
  const languageOwners = [
    ...new Set(facts.filter((plan) => plan.goalKind === "language").map((plan) => plan.userId)),
  ];

  const required = await Promise.all(
    languageOwners.map(
      async (userId) =>
        [
          userId,
          await arePhaseChallengesRequired({ goalKind: "language", readSubscription, userId }),
        ] as const,
    ),
  );

  return new Map(required);
}

export async function loadCurrentPhases(
  plans: readonly Pick<PlanRow, "id">[],
  readSubscription?: typeof findActiveSubscription,
): Promise<Map<string, number | null>> {
  const facts = await loadPlanPhaseFacts({ planIds: plans.map((plan) => plan.id) });
  const required = await loadChallengeRequirements(facts, readSubscription);

  return new Map(
    plans.map((plan) => {
      const planFacts = facts.find((row) => row.planId === plan.id);

      const phase = planFacts
        ? getCurrentPhaseFromFacts({
            facts: planFacts,
            phaseChallengesRequired:
              planFacts.goalKind !== "language" || (required.get(planFacts.userId) ?? true),
          })
        : null;

      return [plan.id, phase];
    }),
  );
}

async function loadPlanProgress(
  plans: readonly PlanRow[],
  readSubscription?: typeof findActiveSubscription,
) {
  const planIds = plans.map((plan) => plan.id);

  const [lessons, ends, currentPhases] = await Promise.all([
    prisma.planItem.findMany({ where: { kind: "lesson", planId: { in: planIds } } }),
    prisma.planItem.groupBy({
      _max: { scheduledFor: true },
      by: ["planId"],
      where: { planId: { in: planIds } },
    }),
    loadCurrentPhases(plans, readSubscription),
  ]);

  return { currentPhases, ends, lessons };
}

function toPlanSummary({
  plan,
  progress,
}: {
  plan: PlanRow;
  progress: Awaited<ReturnType<typeof loadPlanProgress>>;
}): GoalView["plan"] {
  const end = progress.ends.find((row) => row.planId === plan.id)?._max.scheduledFor ?? null;
  const phases = parsePlanPhases(plan.phases);

  return {
    currentPhase: progress.currentPhases.get(plan.id) ?? null,
    endDate: end ? toIsoDate(end) : null,
    ...countLessonProgress(progress.lessons.filter((item) => item.planId === plan.id)),
    phaseCount: phases.length,
    ready: phases.length > 0,
  };
}

function toGoalView({
  activeGoalId,
  audience,
  countries,
  goal,
  plan,
  progress,
  scripts,
}: {
  activeGoalId: string | null;
  audience: GoalView["audience"];
  countries: GoalCountryFields;
  goal: Goal;
  plan: PlanRow | undefined;
  progress: Awaited<ReturnType<typeof loadPlanProgress>>;
  scripts: ReadingScripts;
}): GoalView {
  const language = goal.kind === "language" ? goal.targetLanguage : null;

  const reader = getReaderScriptView({ language, scripts, userLanguage: goal.language });

  const read = (text: string) =>
    inReadingScript({ language: language ?? "", script: reader.readingScript, text });

  return {
    ...reader,
    ...countries,
    audience,
    createdAt: goal.createdAt.toISOString(),
    dailyMinutes: goal.dailyMinutes,
    details: isJsonObject(goal.details) ? goal.details : {},
    displayName: goal.displayName,
    examBlueprintId: goal.examBlueprintId,
    id: goal.id,
    isActive: goal.id === activeGoalId,
    kind: goal.kind,
    language: goal.language,
    languageFlag: getGoalLanguageFlag(goal),
    plan: plan ? toPlanSummary({ plan, progress }) : null,
    primaryCourseId: goal.primaryCourseId,
    prompt: goal.prompt,
    regionChoices: getGoalRegionChoices(goal),
    status: goal.status,
    studyDays: getStudyDays({ dailyMinutes: goal.dailyMinutes, settings: plan?.settings }),
    studyTime: goal.studyTime,
    targetDate: goal.targetDate ? toIsoDate(goal.targetDate) : null,
    targetLanguage: goal.targetLanguage,
    targetRegion: goal.targetRegion,
    timezone: goal.timezone,
    title: read(goal.title),
  };
}

async function loadGoalReadingScripts(
  goals: readonly Goal[],
  readScripts: typeof loadReadingScripts,
): Promise<ReadingScripts> {
  const userId = goals[0]?.userId;
  return userId ? readScripts(userId) : {};
}

/** GET callers pass `readActiveSubscription`, `readRecentCountries` and `readReadingScripts`; writes read them fresh. */
export async function loadGoalViews({
  activeGoalId,
  goals,
  readRecentCountries,
  readScripts = loadReadingScripts,
  readSubscription,
}: {
  activeGoalId: string | null;
  goals: readonly Goal[];
  readRecentCountries?: typeof loadRecentCountries;
  readScripts?: typeof loadReadingScripts;
  readSubscription?: typeof findActiveSubscription;
}): Promise<GoalView[]> {
  const plans = await prisma.plan.findMany({
    select: { goalId: true, id: true, phases: true, settings: true },
    where: { goalId: { in: goals.map((goal) => goal.id) } },
  });

  const [progress, countries, scripts] = await Promise.all([
    loadPlanProgress(plans, readSubscription),
    loadGoalCountryViews({ goals, readRecentCountries }),
    loadGoalReadingScripts(goals, readScripts),
  ]);

  return countries.map(({ audience, countries: countryView, goal }) =>
    toGoalView({
      activeGoalId,
      audience,
      countries: countryView,
      goal,
      plan: plans.find((plan) => plan.goalId === goal.id),
      progress,
      scripts,
    }),
  );
}

export async function findActiveGoalId(
  userId: string,
  knownProfile?: Pick<UserLearningProfile, "activeGoalId"> | null,
  db: TransactionClient = prisma,
): Promise<string | null> {
  const profile =
    knownProfile === undefined
      ? await db.userLearningProfile.findUnique({
          select: { activeGoalId: true },
          where: { userId },
        })
      : knownProfile;

  if (profile?.activeGoalId) {
    return profile.activeGoalId;
  }

  const first = await db.goal.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
    where: { status: "active", userId },
  });

  return first?.id ?? null;
}

export function toGoalPathView({
  dailyMinutes: _dailyMinutes,
  plan,
  studyDays: _studyDays,
  studyTime: _studyTime,
  targetDate,
  ...goal
}: GoalView): GoalPathView {
  return {
    ...goal,
    examDate: goal.kind === "exam" ? targetDate : null,
    plan: plan
      ? {
          currentPhase: plan.currentPhase,
          lessonsDone: plan.lessonsDone,
          lessonsTotal: plan.lessonsTotal,
          phaseCount: plan.phaseCount,
          ready: plan.ready,
        }
      : null,
  };
}
