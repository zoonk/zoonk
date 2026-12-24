import "server-only";
import { type BuddyGlasses, type Goal, type UsageKind } from "@zoonk/db";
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
import { readPracticeMistakes } from "../../learner/facts/practice-mistakes";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readUsageTotals } from "../../learner/facts/usage-totals";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { areLiveCallsAvailable } from "../../live-calls/_utils/live-call-providers";
import { listGoalMindMaps } from "../../mind-maps/list-goal-mind-maps";
import { hasChapterMindMaps } from "../../mind-maps/mind-map-contract";
import { listReadyMistakes } from "../../mistakes/mistake-availability";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { listStopsLeft } from "../../sessions/missions/pick-goal-missions";
import { loadGoalNext } from "../../stops/_utils/goal-agenda";
import { type GoalStop } from "../../stops/goal-next-contract";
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

/** A stop's own start, as Today's row starts it; one that opens later is offered with no door. */
function stopOffer({ goalId, stop }: { goalId: string; stop: GoalStop | undefined }): Offer {
  if (!stop || stop.status === "later") {
    return {};
  }

  return { actionable: stop.hold === null, opens: { goalId, kind: "stop", stopKey: stop.key } };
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
        chapterId && areLiveCallsAvailable()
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
      areLiveCallsAvailable() &&
      canUse("conversation"),
    opens: { kind: "examSpeaking" },
  };
}

async function loadEssayOffer({ goal, owned }: GoalScope): Promise<Offer | undefined> {
  if (goal.kind !== "exam" || owned.includes("halfMoon")) {
    return;
  }

  const structure = await loadExamStructure(goal);
  return structure?.formats.some(({ kind }) => kind === "essay") ? {} : undefined;
}

async function loadStopOffers(scope: GoalScope): Promise<Offers> {
  const { goal, now, owned } = scope;
  const [next, essay] = await Promise.all([loadGoalNext({ goal, now }), loadEssayOffer(scope)]);

  if (next?.status !== "study") {
    return { halfMoon: essay };
  }

  const left = listStopsLeft(next);
  const offer = (stop: GoalStop | undefined) => stopOffer({ goalId: goal.id, stop });
  const writing = left.find((stop) => stop.kind === "essay");
  const upNext = [next.mistakes, ...left].find((stop) => stop?.key === next.nextKey);

  const today: Offer = upNext ? { actionable: upNext.hold === null, opens: { kind: "today" } } : {};

  // A language has no fights: studying a stage to its end earns the same pairs.
  const stageEnd =
    goal.kind === "language" ? today : offer(left.find((stop) => stop.kind === "trickster"));

  return {
    aviator: stageEnd,
    catEye: owned.includes("catEye") ? {} : today,
    halfMoon: essay && writing ? offer(writing) : essay,
    monocle: next.following ? {} : stageEnd,
    retro: offer(left.find((stop) => stop.kind === "review")),
    star: stageEnd,
  };
}

async function loadMapOffer({ goal, owned }: GoalScope): Promise<Offer | undefined> {
  if (owned.includes("hexagon") || !hasChapterMindMaps(goal.kind)) {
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
  sponsorId,
  tier,
  userId,
}: Pick<GoalScope, "owned" | "tier" | "userId"> & {
  goal: Goal | null;
  /** The company that pays for what they do, whose uses count. */
  sponsorId?: string;
}): Promise<Offers> {
  const [now, usage] = await Promise.all([getRequestInstant(), readUsageTotals(userId, sponsorId)]);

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
    loadStopOffers(scope),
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
