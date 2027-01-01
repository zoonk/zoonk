import "server-only";
import { db, matching, tables } from "@zoonk/db";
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
import { ownedRowsVisibleTo } from "../library/_utils/library-visibility";
import { readTestedLanguage } from "../library/exams/blueprint-language";
import { type OnboardingMissionsView } from "../onboarding-missions/onboarding-missions-contract";
import { loadFinishedOnboardingMissions } from "../onboarding-missions/onboarding-missions-view";
import { trackFinishedMissions } from "../onboarding-missions/settle-onboarding-missions";
import { toIsoDate } from "../plans/path/plan-date";
import { assertTargetDates, withPlannableDate } from "../plans/target-date-range";
import { saveWorkAnswerFromGoals } from "../profile/questions/infer-work-answer";
import { type OnboardingFirstLesson } from "../view-models/onboarding/onboarding-contract";
import { type CardPlace } from "./_utils/card-goal";
import { startsOwnCourse } from "./_utils/company-course";
import { type CourseGoalOrigin, createGoal } from "./_utils/create-goal-records";
import { findActiveGoalId, loadGoalViews } from "./_utils/goal-view";
import { type GoalReading } from "./goal-breadth";
import {
  type GoalCreateInput,
  type GoalDraft,
  type GoalView,
  goalCreateInputSchema,
} from "./goal-contract";
import { readDraftInstrument, startOnInstrumentCourse } from "./instrument-goal";
import { readGoalOpening } from "./read-goal-opening";

type CreateOrigin = {
  courseStart?: CourseGoalOrigin;
  examPageId?: string;
  keptReading?: GoalReading;
  sourcePlanId?: string;
};

export type GoalRefusal = { decision: RefusedUsage; index: number };

type GoalCreateResult =
  | {
      firstLesson: OnboardingFirstLesson | null;
      goals: GoalView[];
      onboardingMissions: OnboardingMissionsView | null;
      refused: GoalRefusal[];
      status: "created";
    }
  | { refused: GoalRefusal[]; status: "refused" }
  | { status: "invalidReference" }
  | { status: "unauthorized" };

async function hasValidReferences({ goals, userId }: { goals: GoalDraft[]; userId: string }) {
  const blueprintIds = [...new Set(goals.flatMap((goal) => goal.examBlueprintId ?? []))];
  const courseIds = [...new Set(goals.flatMap((goal) => goal.primaryCourseId ?? []))];

  const [blueprints, courses] = await Promise.all([
    db.$count(
      tables.examBlueprints,
      matching.examBlueprints({ ...ownedRowsVisibleTo(userId), id: { in: [...blueprintIds] } }),
    ),
    db.$count(
      tables.courses,
      matching.courses({ OR: [{ visibility: "public" }, { userId }], id: { in: [...courseIds] } }),
    ),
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

  const blueprints = await db.query.examBlueprints.findMany({
    columns: { id: true, structure: true },
    where: { id: { in: [...ids] } },
  });

  return new Map(
    blueprints.flatMap((blueprint) => {
      const language = readTestedLanguage(blueprint.structure);
      return language ? [[blueprint.id, language] as const] : [];
    }),
  );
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
function readNewGoalDates(input: GoalCreateInput): GoalCreateInput {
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
  createdStudy: boolean;
  exams: string[];
  existingId?: string;
  ids: string[];
  invalid?: boolean;
  refused: GoalRefusal[];
};

export function createPathGoals(requested: GoalCreateInput): Promise<GoalCreateResult>;
export function createPathGoals(
  requested: GoalCreateInput,
  origin:
    | { courseStart: CourseGoalOrigin }
    | { examPageId: string }
    | { keptReading: GoalReading; sourcePlanId: string },
): Promise<CourseGoalCreateResult>;
export async function createPathGoals(requested: GoalCreateInput, origin: CreateOrigin = {}) {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" as const };
  }

  const parsed = goalCreateInputSchema.safeParse(requested);

  if (!parsed.success) {
    return { status: "invalidReference" as const };
  }

  return saveGoals({ input: readNewGoalDates(parsed.data), origin, viewer });
}

type StartedDraft = { courseStart?: CourseGoalOrigin; draft: GoalDraft };

/** Before the learner's lock is taken: writing an instrument's course can take a moment. */
async function startInstrumentDrafts(goals: readonly GoalDraft[]): Promise<StartedDraft[] | null> {
  const started = await Promise.all(
    goals.map(async (draft) => {
      const instrument = readDraftInstrument(draft);
      return instrument ? startOnInstrumentCourse({ ...draft, instrument }) : { draft };
    }),
  );

  return started.every((goal) => goal !== null) ? started : null;
}

async function saveGoals({
  input,
  origin: { courseStart, examPageId, keptReading, sourcePlanId },
  viewer,
}: {
  input: GoalCreateInput;
  origin: CreateOrigin;
  viewer: NonNullable<Awaited<ReturnType<typeof getEntitlementViewer>>>;
}): Promise<CourseGoalCreateResult> {
  const { organizationId, userId } = viewer;

  if (!(await hasValidReferences({ goals: input.goals, userId }))) {
    return { status: "invalidReference" };
  }

  if (
    organizationId &&
    !(await startsOwnCourse({ courseStart, goals: input.goals, organizationId }))
  ) {
    return { status: "invalidReference" };
  }

  const [testedLanguages, drafts] = await Promise.all([
    loadTestedLanguages(input.goals),
    startInstrumentDrafts(input.goals),
  ]);

  if (!drafts) {
    return { status: "invalidReference" };
  }

  /** One at a time, so each claim counts the goals created before it. */
  const { finished, result: results } = await trackFinishedMissions(() =>
    drafts.reduce<Promise<CreatedGoals>>(
      async (previous, { courseStart: instrumentStart, draft }, index) => {
        const state = await previous;

        if (state.existingId || state.invalid) {
          return state;
        }

        const id = crypto.randomUUID();

        const decision = await createGoal({
          card: readCardPlace({ draft, index }),
          courseStart: courseStart ?? instrumentStart,
          draft,
          examPageId,
          id,
          input,
          keptReading,
          organizationId: viewer.organizationId,
          select: draft.kind === "explain" ? state.ids.length === 0 : !state.createdStudy,
          sentSourceIds: index === 0 ? input.sourceIds : undefined,
          sourcePlanId,
          testedLanguage:
            (draft.kind === "exam" && testedLanguages.get(draft.examBlueprintId ?? "")) || null,
          userId,
          viewer,
        });

        if (decision.status === "invalidReference") {
          return { ...state, invalid: true };
        }

        if (decision.status === "existing") {
          return courseStart || examPageId || sourcePlanId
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
            createdStudy: state.createdStudy || draft.kind !== "explain",
            exams: draft.kind === "exam" ? [...state.exams, id] : state.exams,
            ids: [...state.ids, id],
          };
        }

        return isRefusedUsage(decision)
          ? { ...state, refused: [...state.refused, { decision, index }] }
          : state;
      },
      Promise.resolve({ created: [], createdStudy: false, exams: [], ids: [], refused: [] }),
    ),
  );

  if (results.existingId) {
    if (sourcePlanId) {
      revalidateCacheTags([getGoalsCacheTag(userId), getLearningProfileCacheTag(userId)]);
    }

    return { goalId: results.existingId, status: "existing" };
  }

  const [mainId] = results.ids;

  if (results.invalid && !mainId) {
    return { status: "invalidReference" };
  }

  if (!mainId) {
    return { refused: results.refused, status: "refused" };
  }

  revalidateCacheTags([
    getAllowanceCacheTag(userId),
    getGoalsCacheTag(userId),
    getLearningProfileCacheTag(userId),
    ...(input.pauseGoalId ? [getLearnerModelCacheTag(userId)] : []),
  ]);

  const [activeGoalId] = await Promise.all([
    findActiveGoalId(userId, undefined, db, viewer.organizationId),
    saveWorkAnswerFromGoals({ goalIds: results.ids, userId }),
  ]);

  await Promise.all(results.exams.map((id) => settleExamBackgroundPlacement(id)));

  const rows = await db.query.goals.findMany({ where: { id: { in: [...results.ids] } } });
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

  const main = goals[0];

  const [opening, views, onboardingMissions] = await Promise.all([
    main ? readGoalOpening(main) : null,
    loadGoalViews({ activeGoalId, goals }),
    loadFinishedOnboardingMissions({ finished, goalId: mainId, userId }),
  ]);

  return {
    firstLesson: opening?.firstLesson ?? null,
    goals: views,
    onboardingMissions,
    refused: results.refused,
    status: "created",
  };
}
