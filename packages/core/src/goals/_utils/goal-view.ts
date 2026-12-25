import { type Goal, type TransactionClient, type UserLearningProfile, db } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { inReadingScript } from "@zoonk/utils/reading-script";
import {
  type ReadingScripts,
  getReaderScriptView,
  loadReadingScripts,
} from "../../language/reading-script/_utils/reader-script";
import { countLessonProgress } from "../../plans/_utils/work-progress";
import { toIsoDate } from "../../plans/path/plan-date";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { type GoalCountryFields } from "../country-contract";
import { type GoalView } from "../goal-contract";
import { type loadRecentCountries } from "./country-suggestions";
import { fallbackGoalId, isListedGoal } from "./current-goal";
import { loadGoalCountryViews } from "./goal-country-views";
import { getGoalLanguageFlag } from "./goal-language-flag";
import { getGoalRegionChoices } from "./goal-region";

type PlanRow = { goalId: string; id: string };

type PlanLessons = ReadonlyMap<string, Awaited<ReturnType<typeof loadPlanLessons>>>;

function loadPlanLessons(planIds: readonly string[]) {
  return db.query.planItems.findMany({
    columns: { lessons: true, planId: true, status: true },
    where: { kind: { in: [...LEARN_KINDS] }, planId: { in: [...planIds] } },
  });
}

function toPlanSummary({
  lessons,
  plan,
}: {
  lessons: PlanLessons;
  plan: PlanRow;
}): GoalView["plan"] {
  const own = lessons.get(plan.id) ?? [];
  const counts = countLessonProgress(own);

  return {
    lessonsDone: counts.known + counts.studied,
    lessonsKnown: counts.known,
    lessonsTotal: counts.total,
    ready: own.length > 0,
  };
}

export function toGoalSettings({
  audience,
  countries,
  goal,
  rebuild,
  scripts,
}: {
  audience: GoalView["audience"];
  countries: GoalCountryFields;
  goal: Goal;
  rebuild: GoalView["rebuild"];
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
    rebuild,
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
  lessons,
  plan,
  rebuild,
  scripts,
}: {
  activeGoalId: string | null;
  audience: GoalView["audience"];
  countries: GoalCountryFields;
  goal: Goal;
  lessons: PlanLessons;
  plan: PlanRow | undefined;
  rebuild: GoalView["rebuild"];
  scripts: ReadingScripts;
}): GoalView {
  const settings = toGoalSettings({ audience, countries, goal, rebuild, scripts });

  return {
    ...settings,
    createdAt: goal.createdAt.toISOString(),
    details: isJsonObject(goal.details) ? goal.details : {},
    examBlueprintId: goal.examBlueprintId,
    examDate: goal.kind === "exam" && goal.targetDate ? toIsoDate(goal.targetDate) : null,
    isActive: goal.id === activeGoalId,
    languageFlag: getGoalLanguageFlag(goal),
    plan: plan ? toPlanSummary({ lessons, plan }) : null,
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

/** GET callers pass `readRecentCountries` and `readReadingScripts`; writes read them fresh. */
export async function loadGoalViews({
  activeGoalId,
  goals,
  readRecentCountries,
  readScripts = loadReadingScripts,
}: {
  activeGoalId: string | null;
  goals: readonly Goal[];
  readRecentCountries?: typeof loadRecentCountries;
  readScripts?: typeof loadReadingScripts;
}): Promise<GoalView[]> {
  const plans = await db.query.plans.findMany({
    columns: { goalId: true, id: true },
    where: { goalId: { in: goals.map((goal) => goal.id) } },
  });

  const [rows, countries, scripts] = await Promise.all([
    loadPlanLessons(plans.map((plan) => plan.id)),
    loadGoalCountryViews({ goals, readRecentCountries }),
    loadGoalReadingScripts(goals, readScripts),
  ]);

  const lessons = Map.groupBy(rows, (item) => item.planId);

  return countries.map(({ audience, countries: countryView, goal, rebuild }) =>
    toGoalView({
      activeGoalId,
      audience,
      countries: countryView,
      goal,
      lessons,
      plan: plans.find((plan) => plan.goalId === goal.id),
      rebuild,
      scripts,
    }),
  );
}

export async function findActiveGoalId(
  userId: string,
  knownProfile?: Pick<UserLearningProfile, "activeGoalId"> | null,
  client: TransactionClient = db,
  organizationId?: string | null,
): Promise<string | null> {
  if (organizationId) {
    const current = await client.query.brandPeople.findFirst({
      columns: {},
      where: { organizationId, userId },
      with: {
        currentGoal: {
          columns: { id: true, kind: true, organizationId: true, status: true, userId: true },
        },
      },
    });

    const selected = current?.currentGoal;

    if (selected && (selected.organizationId !== organizationId || selected.userId !== userId)) {
      return null;
    }

    return selected && isListedGoal(selected)
      ? selected.id
      : fallbackGoalId(client, userId, organizationId);
  }

  if (knownProfile !== undefined && !knownProfile?.activeGoalId) {
    return fallbackGoalId(client, userId);
  }

  const selected = await client.query.goals.findFirst({
    columns: { id: true, kind: true, status: true, userId: true },
    where: knownProfile?.activeGoalId
      ? { id: knownProfile.activeGoalId, userId }
      : { activeProfile: { userId } },
  });

  if ((knownProfile && !selected) || (selected && selected.userId !== userId)) {
    return null;
  }

  return selected && isListedGoal(selected) ? selected.id : fallbackGoalId(client, userId);
}
