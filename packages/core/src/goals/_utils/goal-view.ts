import { type Goal, type TransactionClient, type UserLearningProfile, prisma } from "@zoonk/db";
import "server-only";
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
import { toIsoDate } from "../../plans/path/plan-date";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { parsePlanPhases } from "../../plans/path/plan-state";
import { type GoalCountryFields } from "../country-contract";
import { type GoalView } from "../goal-contract";
import { type loadRecentCountries } from "./country-suggestions";
import { fallbackGoalId, isListedGoal } from "./current-goal";
import { loadGoalCountryViews } from "./goal-country-views";
import { getGoalLanguageFlag } from "./goal-language-flag";
import { getGoalRegionChoices } from "./goal-region";
import {
  type PlanPhaseFacts,
  getCurrentPhaseFromFacts,
  loadPlanPhaseFacts,
} from "./plan-phase-facts";

type PlanRow = { goalId: string; id: string; phases: unknown; settings: unknown };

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

  const [lessons, currentPhases] = await Promise.all([
    prisma.planItem.findMany({
      select: { lessons: true, planId: true, status: true },
      where: {
        kind: { in: [...LEARN_KINDS] },
        planId: { in: planIds },
        status: { not: "skipped" },
      },
    }),
    loadCurrentPhases(plans, readSubscription),
  ]);

  return { currentPhases, lessons: Map.groupBy(lessons, (item) => item.planId) };
}

function toPlanSummary({
  plan,
  progress,
}: {
  plan: PlanRow;
  progress: Awaited<ReturnType<typeof loadPlanProgress>>;
}): GoalView["plan"] {
  const phases = parsePlanPhases(plan.phases);
  const counts = countLessonProgress(progress.lessons.get(plan.id) ?? []);

  return {
    currentPhase: progress.currentPhases.get(plan.id) ?? null,
    lessonsDone: counts.known + counts.studied,
    lessonsKnown: counts.known,
    lessonsTotal: counts.total,
    phaseCount: phases.length,
    ready: phases.length > 0,
  };
}

export function toGoalSettings({
  audience,
  countries,
  goal,
  scripts,
}: {
  audience: GoalView["audience"];
  countries: GoalCountryFields;
  goal: Goal;
  scripts: ReadingScripts;
}) {
  return {
    ...countries,
    ...getReaderScriptView({
      language: goal.kind === "language" ? goal.targetLanguage : null,
      scripts,
      userLanguage: goal.language,
    }),
    audience,
    displayName: goal.displayName,
    id: goal.id,
    kind: goal.kind,
    language: goal.language,
    regionChoices: getGoalRegionChoices(goal),
    status: goal.status,
    targetLanguage: goal.targetLanguage,
    targetRegion: goal.targetRegion,
    timezone: goal.timezone,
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
  const settings = toGoalSettings({ audience, countries, goal, scripts });

  return {
    ...settings,
    createdAt: goal.createdAt.toISOString(),
    details: isJsonObject(goal.details) ? goal.details : {},
    examBlueprintId: goal.examBlueprintId,
    examDate: goal.kind === "exam" && goal.targetDate ? toIsoDate(goal.targetDate) : null,
    isActive: goal.id === activeGoalId,
    languageFlag: getGoalLanguageFlag(goal),
    plan: plan ? toPlanSummary({ plan, progress }) : null,
    primaryCourseId: goal.primaryCourseId,
    prompt: goal.prompt,
    title: inReadingScript({
      language: goal.kind === "language" ? (goal.targetLanguage ?? "") : "",
      script: settings.readingScript,
      text: goal.title,
    }),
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
  if (knownProfile !== undefined && !knownProfile?.activeGoalId) {
    return fallbackGoalId(db, userId);
  }

  const selected = await db.goal.findFirst({
    select: { id: true, kind: true, status: true, userId: true },
    where: knownProfile?.activeGoalId
      ? { id: knownProfile.activeGoalId, userId }
      : { activeProfile: { userId } },
  });

  if ((knownProfile && !selected) || (selected && selected.userId !== userId)) {
    return null;
  }

  return selected && isListedGoal(selected) ? selected.id : fallbackGoalId(db, userId);
}
