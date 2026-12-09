import "server-only";
import { isLiveCallAvailable } from "@zoonk/ai/tasks/language/live-call-session";
import { type BuddyGlasses, type Goal, type StudySessionBlock, type UsageKind } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { evaluateUsage } from "../../entitlements/_utils/evaluate-usage";
import { getUsageCounts } from "../../entitlements/_utils/usage-counts";
import { type EntitlementTier } from "../../entitlements/contract";
import { getEstimatedCostMicros, getExamPrepAccess } from "../../entitlements/limits";
import { getSpeakingMockExam } from "../../exams/language-exam";
import { getMockOptions } from "../../exams/mocks/get-mock-options";
import { readGoalSpeakingFormat } from "../../language/exam-speaking/_utils/exam-speaking-setup";
import { MAX_PRONUNCIATION_ROUND_SENTENCES } from "../../language/pronunciation/pronunciation-rules";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readDuePronunciation } from "../../learner/facts/due-pronunciation";
import { readExtraWritingLimit } from "../../learner/facts/extra-writing";
import { readPracticeMistakes } from "../../learner/facts/practice-mistakes";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readTodayPlanSession } from "../../learner/facts/today-plan-session";
import { readUsageTotals } from "../../learner/facts/usage-totals";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { listGoalMindMaps } from "../../mind-maps/list-goal-mind-maps";
import { hasMindMapsPage } from "../../mind-maps/mind-map-contract";
import { listReadyMistakes } from "../../mistakes/mistake-availability";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { readBlockPayload } from "../../sessions/block-payload";
import { getStoredBlockWait } from "../../sessions/block-wait";
import { getDayMissions } from "../../sessions/missions/get-day-missions";
import { type CollectionOpens } from "../collection-contract";

type Offer = { opens?: CollectionOpens; actionable?: boolean };
type Offers = Partial<Record<BuddyGlasses, Offer>>;
type CanUse = (kind: UsageKind, required?: number, seconds?: number) => boolean;

type GoalScope = {
  goal: Goal;
  now: Date;
  owned: readonly BuddyGlasses[];
  tier: EntitlementTier;
  timeZone: string;
  userId: string;
};

const SECONDS_PER_MINUTE = 60;

function blockOffer(block: StudySessionBlock | undefined): Offer {
  return block ? { actionable: true, opens: { blockId: block.id, kind: "block" } } : {};
}

async function loadLanguageOffers(
  { goal, owned, tier, userId }: GoalScope,
  canUse: CanUse,
): Promise<Offers> {
  if (goal.kind !== "language") {
    return {};
  }

  const offersHeart = tier !== "guest" && !owned.includes("heart");

  const [plan, due] = await Promise.all([
    offersHeart ? readSavedPlan(userId, goal.id) : null,
    goal.targetLanguage && !owned.includes("shutter")
      ? readDuePronunciation(userId, goal.targetLanguage)
      : null,
  ]);

  const chapterId =
    plan?.items.find((item) => item.status === "todo" && item.chapterId)?.chapterId ??
    plan?.items.findLast((item) => item.chapterId)?.chapterId;

  return {
    ...(offersHeart && {
      heart:
        chapterId && isLiveCallAvailable()
          ? {
              actionable: canUse("conversation", 1, SECONDS_PER_MINUTE),
              opens: { chapterId, kind: "call" },
            }
          : {},
    }),
    shutter: due
      ? {
          actionable: canUse("assist", Math.min(due.count, MAX_PRONUNCIATION_ROUND_SENTENCES)),
          opens: { goalId: goal.id, kind: "pronunciation" },
        }
      : {},
  };
}

async function loadMockOffer({ goal, owned, tier }: GoalScope): Promise<Offer> {
  if (owned.includes("goggles")) {
    return {};
  }

  if (!getExamPrepAccess(tier).includesMockExams) {
    return { opens: { kind: "mockChooser" } };
  }

  const mocks = await getMockOptions({ goalId: goal.id });

  const available =
    mocks.status === "ready" &&
    mocks.view.access === "open" &&
    (mocks.view.running ||
      mocks.view.options.some(
        (option) => !option.availability && (option.questions > 0 || option.written.length > 0),
      ));

  return available ? { actionable: true, opens: { kind: "mockChooser" } } : {};
}

async function loadExamHeartOffer(
  { goal, owned, tier }: GoalScope,
  canUse: CanUse,
): Promise<Offer | undefined> {
  if (goal.kind !== "exam" || tier === "guest" || owned.includes("heart")) {
    return;
  }

  const examBlueprint = goal.examBlueprintId
    ? await readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
    : null;

  const speaking = await readGoalSpeakingFormat({ ...goal, examBlueprint });

  if (!speaking && !getSpeakingMockExam(goal)) {
    return;
  }

  return {
    actionable:
      (!speaking || getExamPrepAccess(tier).includesMockExams) &&
      isLiveCallAvailable() &&
      canUse("conversation"),
    opens: { kind: "examSpeaking" },
  };
}

async function loadWritingOffer(
  { goal, now, owned, timeZone, userId }: GoalScope,
  blocks: readonly StudySessionBlock[],
): Promise<Offer | undefined> {
  if (owned.includes("halfMoon")) {
    return;
  }

  const writing = blocks.find(
    (block) => block.kind === "produce" && readBlockPayload(block).writing,
  );

  if (!writing) {
    const structure = await loadExamStructure(goal);
    return structure?.formats.some(({ kind }) => kind === "essay") ? {} : undefined;
  }

  const payload = readBlockPayload(writing);

  if (payload.extra && !payload.writing?.admissionId) {
    const localDate = getDateInTimeZone({ date: now, timeZone });
    const limit = await readExtraWritingLimit(userId, toIsoDate(localDate));

    if (limit) {
      return { opens: { blockId: writing.id, kind: "block" } };
    }
  }

  return blockOffer(writing);
}

async function loadDayOffers(scope: GoalScope, canUse: CanUse): Promise<Offers> {
  const { goal, now, owned, timeZone, userId } = scope;
  const session = await readTodayPlanSession(userId, goal.id, timeZone);
  const blocks = session?.blocks ?? [];

  const startable = blocks.filter(
    (block) =>
      (block.status === "pending" || block.status === "active") &&
      !getStoredBlockWait({ block, blocks }),
  );

  const [missions, writing] = await Promise.all([
    session && !session.fullMealAt && !owned.includes("catEye")
      ? getDayMissions({ session, through: now, timeZone })
      : [],
    goal.kind === "exam" ? loadWritingOffer(scope, startable) : undefined,
  ]);

  const reviews = startable.find(
    (block) =>
      block.kind === "review" &&
      readBlockPayload(block).capsules.some(({ itemIds }) => itemIds.length > 0),
  );

  const checkpoints = startable.map((block) => ({
    block,
    checkpoint: readBlockPayload(block).checkpoint,
  }));

  const findCheckpoint = (kind: "boss" | "finalBoss" | "weekly") =>
    checkpoints.find(
      ({ checkpoint }) =>
        checkpoint?.kind === kind &&
        !checkpoint.mock &&
        (kind !== "weekly" || checkpoint.weeklyActivity === "trickster"),
    )?.block;

  const availableMissions = missions.filter(({ status }) => status === "todo");
  const canAdvanceMeal = availableMissions.some(({ opens, waitReason }) => opens && !waitReason);

  const hasAllowanceForMeal = availableMissions.every(({ opens }) => {
    if (!opens) {
      return false;
    }

    if (opens.kind === "buddy") {
      return canUse("tutorMessage");
    }

    if (opens.kind === "call") {
      return canUse("conversation", 1, SECONDS_PER_MINUTE);
    }

    if (opens.kind === "pronunciation") {
      return canUse("assist");
    }

    return opens.kind !== "mockChooser" || getExamPrepAccess(scope.tier).includesMockExams;
  });

  return {
    aviator: blockOffer(findCheckpoint("weekly")),
    catEye: canAdvanceMeal ? { actionable: hasAllowanceForMeal, opens: { kind: "today" } } : {},
    halfMoon: writing,
    monocle: blockOffer(findCheckpoint("finalBoss")),
    retro: blockOffer(reviews),
    star: blockOffer(findCheckpoint("boss")),
  };
}

async function loadMapOffer({ goal, owned }: GoalScope): Promise<Offer | undefined> {
  if (owned.includes("hexagon") || !hasMindMapsPage(goal.kind)) {
    return;
  }

  const result = await listGoalMindMaps({ goalId: goal.id });

  const available =
    result.status === "ready" &&
    (result.mindMaps.chapters.some(({ status }) => status === "ready") ||
      result.mindMaps.lessonGroups.some(({ count }) => count > 0));

  return available ? { actionable: true, opens: { kind: "mindMaps" } } : {};
}

async function loadMistakeOffer({
  goal,
  now,
  owned,
  timeZone,
  userId,
}: GoalScope): Promise<Offer | undefined> {
  if (owned.includes("flipUp")) {
    return;
  }

  const mistakes = await readPracticeMistakes(userId, goal.id);

  const ready = listReadyMistakes({
    localDate: getDateInTimeZone({ date: now, timeZone }),
    mistakes,
    timeZone,
  });

  return ready.length > 0 ? { actionable: true, opens: { kind: "mistakes" } } : undefined;
}

const ALWAYS_OFFERED: Offers = {
  aviator: {},
  catEye: {},
  monocle: {},
  retro: {},
  round: {},
  star: {},
};

export async function loadCollectionOffers({
  goal,
  owned,
  tier,
  userId,
}: Pick<GoalScope, "owned" | "tier" | "userId"> & { goal: Goal | null }): Promise<Offers> {
  const [now, usage] = await Promise.all([getRequestInstant(), readUsageTotals(userId)]);

  const canUse: CanUse = (kind, required = 1, seconds = 0) =>
    evaluateUsage({
      costMicros: required * getEstimatedCostMicros({ generated: false, kind, seconds }),
      counts: getUsageCounts(usage, kind),
      generated: false,
      kind,
      now,
      required,
      tier,
    }).status === "allowed";

  const canTutor = goal && goal.status !== "archived" && goal.kind !== "explain";

  const buddy: Offer = canTutor
    ? { actionable: canUse("tutorMessage"), opens: { kind: "buddy" } }
    : {};

  const diamond = tier === "guest" ? undefined : buddy;

  if (!goal) {
    return { ...ALWAYS_OFFERED, diamond };
  }

  const scope = { goal, now, owned, tier, timeZone: getAnswerTimeZone({ goal }), userId };

  const [day, language, examHeart, flipUp, goggles, hexagon] = await Promise.all([
    loadDayOffers(scope, canUse),
    loadLanguageOffers(scope, canUse),
    loadExamHeartOffer(scope, canUse),
    loadMistakeOffer(scope),
    goal.kind === "exam" ? loadMockOffer(scope) : undefined,
    loadMapOffer(scope),
  ]);

  return {
    ...ALWAYS_OFFERED,
    ...day,
    ...language,
    ...(examHeart && { heart: examHeart }),
    diamond,
    flipUp,
    goggles,
    hexagon,
  };
}
