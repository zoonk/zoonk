import "server-only";
import { prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { trackOnboardingProgress } from "../analytics/track-onboarding-progress";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
} from "../cache/tags";
import { getEntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage, isRefusedUsage } from "../entitlements/contract";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { settleExamBackgroundPlacement } from "../learner/placement/background-placement";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { readTestedLanguage } from "../library/exams/blueprint-language";
import { toIsoDate } from "../plans/planner/plan-calendar";
import { assertTargetDates, withPlannableDate } from "../plans/target-date-range";
import { saveWorkAnswerFromGoals } from "../profile/questions/infer-work-answer";
import {
  type CardPlace,
  type CourseGoalOrigin,
  createGoal,
  selectCreatedGoal,
} from "./_utils/create-goal-records";
import { findActiveGoalId, loadGoalViews, toGoalPathView } from "./_utils/goal-view";
import { assignDailyMinutes } from "./daily-budget";
import { type GoalReading } from "./goal-breadth";
import {
  type GoalCreateInput,
  type GoalDraft,
  type GoalPathView,
  type GoalView,
} from "./goal-contract";
import { type PathGoalCreateInput, pathGoalCreateInputSchema } from "./goal-path-contract";

type CreateOrigin = { courseStart?: CourseGoalOrigin; keptReading?: GoalReading };
type SharedCreateInput = Omit<GoalCreateInput, "dailyMinutes">;

export type GoalRefusal = { decision: RefusedUsage; index: number };

/** The runs each goal has saved, which a card confirmed again follows instead of paying again. */
export type SavedRuns = { generationId: string | null; goalId: string; researchId: string | null };

type DayTooShort = { goals: number; minutes: number; status: "dayTooShort" };

export type GoalCreateResult<View = GoalView> =
  | { goals: View[]; refused: GoalRefusal[]; saved: SavedRuns[]; status: "created" }
  | { refused: GoalRefusal[]; status: "refused" }
  | { status: "invalidReference" }
  | { status: "unauthorized" }
  | DayTooShort;

async function hasValidReferences({ goals, userId }: { goals: GoalDraft[]; userId: string }) {
  const blueprintIds = [...new Set(goals.flatMap((goal) => goal.examBlueprintId ?? []))];
  const courseIds = [...new Set(goals.flatMap((goal) => goal.primaryCourseId ?? []))];

  const [blueprints, courses] = await Promise.all([
    prisma.examBlueprint.count({
      where: { ...libraryRowsVisibleTo(userId), id: { in: blueprintIds } },
    }),
    prisma.course.count({
      where: { OR: [{ visibility: "public" }, { userId }], id: { in: courseIds } },
    }),
  ]);

  return blueprints === blueprintIds.length && courses === courseIds.length;
}

async function loadTestedLanguages(goals: GoalDraft[]): Promise<Map<string, string>> {
  const ids = [
    ...new Set(goals.flatMap((goal) => (goal.kind === "exam" && goal.examBlueprintId) || [])),
  ];

  if (ids.length === 0) {
    return new Map();
  }

  const blueprints = await prisma.examBlueprint.findMany({
    select: { id: true, structure: true },
    where: { id: { in: ids } },
  });

  return new Map(
    blueprints.flatMap((blueprint) => {
      const language = readTestedLanguage(blueprint.structure);
      return language ? [[blueprint.id, language] as const] : [];
    }),
  );
}

async function chooseActiveGoalId({
  input,
  mainId,
  userId,
}: {
  input: SharedCreateInput;
  mainId: string;
  userId: string;
}): Promise<string> {
  if (input.goals.some((goal) => goal.kind !== "explain")) {
    return mainId;
  }

  return (await findActiveGoalId(userId)) ?? mainId;
}

async function selectNewGoals({
  input,
  mainId,
  userId,
}: {
  input: SharedCreateInput;
  mainId: string;
  userId: string;
}): Promise<string> {
  const activeGoalId = await chooseActiveGoalId({ input, mainId, userId });

  await selectCreatedGoal({ activeGoalId, userId });

  revalidateCacheTags([
    getAllowanceCacheTag(userId),
    getGoalsCacheTag(userId),
    getLearningProfileCacheTag(userId),
    ...(input.pauseGoalId ? [getLearnerModelCacheTag(userId)] : []),
  ]);

  return activeGoalId;
}

function isCardGoal(goal: GoalDraft): boolean {
  const onboardingId = goal.details?.onboardingId;
  return typeof onboardingId === "string" && onboardingId !== "";
}

/**
 * A card's date can stop being ahead after the card was read (past midnight, or confirmed in
 * another zone than the draft's), so a goal from a card (`details.onboardingId`) takes its date as
 * the card reads it; a date no card gave is refused as sent.
 */
function readNewGoalDates(input: SharedCreateInput): SharedCreateInput {
  const timeZone = getAnswerTimeZone({ goal: null, timeZone: input.timeZone });
  const today = toIsoDate(getDateInTimeZone({ date: new Date(), timeZone }));

  const goals = input.goals.map((goal) =>
    isCardGoal(goal) ? withPlannableDate({ draft: goal, today }) : goal,
  );

  assertTargetDates({
    latestOnly: false,
    targets: goals.map((goal, index) => ({
      path: ["goals", index, "targetDate"],
      targetDate: goal.targetDate,
    })),
    today,
  });

  return { ...input, goals };
}

/** `Goal.onboardingPlace` is a smallint. */
const MAX_CARD_PLACE = 32_767;

function isCardPlace(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MAX_CARD_PLACE;
}

/**
 * "Looks right" sends a card's goals in its order, and a goal started later from the card's waiting
 * row names its place.
 */
function readCardPlace({
  draft,
  index,
}: {
  draft: GoalDraft;
  index: number;
}): CardPlace | undefined {
  const { onboardingId, onboardingPlace } = draft.details ?? {};

  if (typeof onboardingId !== "string" || !isUuid(onboardingId)) {
    return undefined;
  }

  return { draftId: onboardingId, place: isCardPlace(onboardingPlace) ? onboardingPlace : index };
}

type CourseGoalCreateResult = GoalCreateResult | { goalId: string; status: "existing" };

type CreatedGoals = {
  created: string[];
  exams: string[];
  existingId?: string;
  ids: string[];
  refused: GoalRefusal[];
};

export function createGoals(
  requested: GoalCreateInput,
  origin?: { courseStart?: never; keptReading: GoalReading },
): Promise<GoalCreateResult>;
export function createGoals(
  requested: GoalCreateInput,
  origin: { courseStart: CourseGoalOrigin; keptReading?: never },
): Promise<CourseGoalCreateResult>;
export async function createGoals(
  requested: GoalCreateInput,
  origin: CreateOrigin = {},
): Promise<CourseGoalCreateResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const input = readNewGoalDates(requested);
  const minutes = assignDailyMinutes({ ...input, dailyMinutes: requested.dailyMinutes });
  return Array.isArray(minutes) ? saveGoals({ input, minutes, origin, viewer }) : minutes;
}

export type PathGoalCreateResult = Exclude<GoalCreateResult<GoalPathView>, DayTooShort>;

export function createPathGoals(
  requested: PathGoalCreateInput,
  origin?: { courseStart?: never; keptReading: GoalReading },
): Promise<PathGoalCreateResult>;
export function createPathGoals(
  requested: PathGoalCreateInput,
  origin: { courseStart: CourseGoalOrigin; keptReading?: never },
): Promise<PathGoalCreateResult | { goalId: string; status: "existing" }>;
export async function createPathGoals(requested: PathGoalCreateInput, origin: CreateOrigin = {}) {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" as const };
  }

  const parsed = pathGoalCreateInputSchema.safeParse(requested);

  if (!parsed.success) {
    return { status: "invalidReference" as const };
  }

  const saved = await saveGoals({
    input: readNewGoalDates(parsed.data),
    minutes: [],
    origin,
    viewer,
  });

  return saved.status === "created"
    ? { ...saved, goals: saved.goals.map((goal) => toGoalPathView(goal)) }
    : saved;
}

async function saveGoals({
  input,
  minutes,
  origin: { courseStart, keptReading },
  viewer,
}: {
  input: SharedCreateInput;
  minutes: readonly number[];
  origin: CreateOrigin;
  viewer: NonNullable<Awaited<ReturnType<typeof getEntitlementViewer>>>;
}): Promise<Exclude<CourseGoalCreateResult, DayTooShort>> {
  const { userId } = viewer;

  if (!(await hasValidReferences({ goals: input.goals, userId }))) {
    return { status: "invalidReference" };
  }

  const testedLanguages = await loadTestedLanguages(input.goals);

  /** One at a time, so each claim counts the goals created before it. */
  const results = await input.goals.reduce<Promise<CreatedGoals>>(
    async (previous, draft, index) => {
      const state = await previous;

      if (state.existingId) {
        return state;
      }

      const id = crypto.randomUUID();

      const decision = await createGoal({
        card: readCardPlace({ draft, index }),
        courseStart,
        dailyMinutes: minutes[index],
        draft,
        id,
        input,
        keptReading,
        sentSourceIds: index === 0 ? input.sourceIds : undefined,
        testedLanguage:
          (draft.kind === "exam" && testedLanguages.get(draft.examBlueprintId ?? "")) || null,
        userId,
        viewer,
      });

      if (decision.status === "existing") {
        return courseStart
          ? { ...state, existingId: decision.goalId }
          : {
              ...state,
              exams: draft.kind === "exam" ? [...state.exams, decision.goalId] : state.exams,
              ids: [...state.ids, decision.goalId],
            };
      }

      if (decision.status === "allowed") {
        return {
          ...state,
          created: [...state.created, id],
          exams: draft.kind === "exam" ? [...state.exams, id] : state.exams,
          ids: [...state.ids, id],
        };
      }

      return isRefusedUsage(decision)
        ? { ...state, refused: [...state.refused, { decision, index }] }
        : state;
    },
    Promise.resolve({ created: [], exams: [], ids: [], refused: [] }),
  );

  if (results.existingId) {
    return { goalId: results.existingId, status: "existing" };
  }

  const [mainId] = results.ids;

  if (!mainId) {
    return { refused: results.refused, status: "refused" };
  }

  // A confirm that only found goals made before leaves the goal the learner studies as it is.
  const activeGoalId =
    results.created.length > 0
      ? await selectNewGoals({ input, mainId, userId })
      : ((await findActiveGoalId(userId)) ?? mainId);

  await saveWorkAnswerFromGoals({ goalIds: results.ids, userId });
  await Promise.all(results.exams.map((id) => settleExamBackgroundPlacement(id)));

  const rows = await prisma.goal.findMany({ where: { id: { in: results.ids } } });
  const goals = results.ids.flatMap((id) => rows.find((goal) => goal.id === id) ?? []);

  goals
    .filter((goal) => results.created.includes(goal.id))
    .forEach((goal) =>
      trackOnboardingProgress({
        at: goal.createdAt.getTime(),
        goalId: goal.id,
        stage: "goal_created",
      }),
    );

  return {
    goals: await loadGoalViews({ activeGoalId, goals }),
    refused: results.refused,
    saved: goals.map((goal) => ({
      generationId: goal.generationRunId,
      goalId: goal.id,
      researchId: goal.researchRunId,
    })),
    status: "created",
  };
}
