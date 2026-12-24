import {
  type Goal,
  type TransactionClient,
  type UserLearningProfile,
  and,
  prisma,
} from "@zoonk/db";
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
  return prisma.orm.public.PlanItem.where((row) =>
    and(row.kind.in([...LEARN_KINDS]), row.planId.in([...planIds])),
  )
    .select("lessons", "planId", "status")
    .all();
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
  const plans = await prisma.orm.public.Plan.where((row) =>
    row.goalId.in(goals.map((goal) => goal.id)),
  )
    .select("goalId", "id")
    .all();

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
  db: TransactionClient = prisma,
  organizationId?: string | null,
): Promise<string | null> {
  if (organizationId) {
    const current = await db.orm.public.BrandPerson.where({ organizationId, userId })
      .select("organizationId")
      .include("currentGoal", (goals) =>
        goals.select("id", "kind", "organizationId", "status", "userId"),
      )
      .first();

    const selected = current?.currentGoal;

    if (selected && (selected.organizationId !== organizationId || selected.userId !== userId)) {
      return null;
    }

    return selected && isListedGoal(selected)
      ? selected.id
      : fallbackGoalId(db, userId, organizationId);
  }

  if (knownProfile !== undefined && !knownProfile?.activeGoalId) {
    return fallbackGoalId(db, userId);
  }

  const known = knownProfile?.activeGoalId;

  const selected = await db.orm.public.Goal.where((goal) =>
    known ? and(goal.id.eq(known), goal.userId.eq(userId)) : goal.activeProfile.some({ userId }),
  )
    .select("id", "kind", "status", "userId")
    .first();

  if ((knownProfile && !selected) || (selected && selected.userId !== userId)) {
    return null;
  }

  return selected && isListedGoal(selected) ? selected.id : fallbackGoalId(db, userId);
}
