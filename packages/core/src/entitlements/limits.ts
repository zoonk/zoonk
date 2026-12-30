import { type UsageKind } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type EntitlementTier } from "./contract";

/** Hard caps block until reset; fair use spaces new requests without blocking the period. */
type UsageRule = {
  day?: number;
  daySeconds?: number;
  fairUseDay?: number;
  generatedTotal?: number;
  rolling30Days?: number;
  total?: number;
};

const SECONDS_PER_MINUTE = 60;

/**
 * Gemini Live bills the whole call again with every reply, so a call costs more a minute the longer
 * it runs. Fitted to real calls, rounded up.
 */
const GEMINI_SECOND_COST_MICROS = 400;
const GEMINI_SECOND_SQUARED_COST_MICROS = 0.7;

/** GPT-Live bills by the second, and at least this much of a session. */
const GPT_MINUTE_COST_MICROS = 50_000;
const GPT_LEAST_BILLED_SECONDS = 15;

const CALL_CHECKS_COST_MICROS = 10_000;

/** Writing a situation of the learner's own, before any call. */
const CALL_SITUATION_COST_MICROS = 60_000;

/** Connection overhead reserves money without reducing the learner's allowed talk time. */
const LIVE_CALL_OVERHEAD_SECONDS = 15;

/**
 * After the talk time, so the character can say goodbye once the learner has had their last word.
 * Held in the deadline and the reserved money, never in the learner's call minutes.
 */
export const LIVE_CALL_WRAP_UP_SECONDS = 45;
export const LIVE_CALL_ATTEMPTS_PER_DAY = 30;
export const LIVE_CALL_CONNECT_WINDOW_SECONDS = 60;

/** Reservations bound admission; settlement still records overruns. */
const PLUS_CALL_BUDGET_MICROS_A_MONTH = 7_400_000;
const FREE_CALL_MINUTES_A_DAY = 2;
const PLUS_CALL_MINUTES_A_DAY = 20;
const FREE_CALL_BUDGET_MICROS_A_MONTH = 425_000;
const FREE_CALL_MINUTES_A_MONTH = 5;
const PLUS_CALL_MINUTES_A_MONTH = 87;

export function getCallMonthlyBudgetMicros(tier: EntitlementTier): number {
  if (tier === "plus") {
    return PLUS_CALL_BUDGET_MICROS_A_MONTH;
  }

  return tier === "free" ? FREE_CALL_BUDGET_MICROS_A_MONTH : 0;
}

export function getGeminiLiveCostMicros(seconds: number): number {
  return (
    CALL_CHECKS_COST_MICROS +
    Math.ceil(
      seconds * GEMINI_SECOND_COST_MICROS + seconds ** 2 * GEMINI_SECOND_SQUARED_COST_MICROS,
    )
  );
}

export function getGptLiveCostMicros(seconds: number): number {
  return (
    CALL_CHECKS_COST_MICROS +
    Math.ceil(
      (Math.max(GPT_LEAST_BILLED_SECONDS, seconds) * GPT_MINUTE_COST_MICROS) / SECONDS_PER_MINUTE,
    )
  );
}

/**
 * What a call holding these talk seconds reserves, with its overhead and its wrap-up: enough for
 * either model, since the one that takes the call is known only once it's connected.
 */
export function getLiveCallReservationMicros(talkSeconds: number): number {
  const seconds = talkSeconds + LIVE_CALL_WRAP_UP_SECONDS + LIVE_CALL_OVERHEAD_SECONDS;
  return Math.max(getGeminiLiveCostMicros(seconds), getGptLiveCostMicros(seconds));
}

export const FREE_LESSON_LIMIT = 20;

/**
 * A code step passes only with a finished run, so a cap a learner could reach would block a lesson
 * they already started. These ceilings bound the cost of runs independently of the day's AI budget.
 */
const CODE_RUN_CEILING = 300;
const GUEST_CODE_RUN_CEILING = 60;
export const USAGE_WINDOW_MS = 30 * MS_PER_DAY;

const USAGE_RULES: Record<EntitlementTier, Record<UsageKind, UsageRule>> = {
  free: {
    assist: { day: 100, rolling30Days: 500 },
    codeRun: { day: CODE_RUN_CEILING },
    conversation: {
      daySeconds: FREE_CALL_MINUTES_A_DAY * SECONDS_PER_MINUTE,
      rolling30Days: FREE_CALL_MINUTES_A_MONTH * SECONDS_PER_MINUTE,
    },
    explanation: { day: 5, rolling30Days: 20 },
    goal: { day: 3, rolling30Days: 10 },
    lessonStart: { rolling30Days: FREE_LESSON_LIMIT },
    mindMap: { day: 3, rolling30Days: 10 },
    outline: { day: 3, rolling30Days: 10 },
    tutorMessage: { day: 10, rolling30Days: 100 },
    upload: { day: 3, rolling30Days: 10 },
  },
  guest: {
    assist: { day: 40, rolling30Days: 100 },
    codeRun: { day: GUEST_CODE_RUN_CEILING },
    conversation: { total: 0 },
    explanation: { day: 5, rolling30Days: 10 },
    goal: { total: 1 },
    lessonStart: { generatedTotal: 40, total: 60 },
    mindMap: { total: 1 },
    outline: { total: 1 },
    tutorMessage: { total: 0 },
    /** Two, so a blurry photo can be taken again; core bounds a guest's file to one page. */
    upload: { total: 2 },
  },
  plus: {
    assist: { fairUseDay: 1000 },
    codeRun: { day: CODE_RUN_CEILING },
    conversation: {
      daySeconds: PLUS_CALL_MINUTES_A_DAY * SECONDS_PER_MINUTE,
      rolling30Days: PLUS_CALL_MINUTES_A_MONTH * SECONDS_PER_MINUTE,
    },
    explanation: { fairUseDay: 200 },
    goal: { day: 10 },
    lessonStart: { fairUseDay: 200 },
    mindMap: { day: 300, rolling30Days: 1200 },
    outline: { fairUseDay: 30 },
    tutorMessage: { fairUseDay: 300 },
    upload: { fairUseDay: 30 },
  },
};

export function getRollingClaimReadLimit(kind: UsageKind): number {
  return Math.max(1, ...Object.values(USAGE_RULES).map((rules) => rules[kind].rolling30Days ?? 0));
}

const ACTIVE_GOAL_LIMITS: Record<EntitlementTier, number | null> = {
  free: 3,
  guest: 1,
  plus: null,
};

const GOAL_COST_MICROS = 1_800_000;

/** One more run of work a goal already paid for once, after its last one failed. */
export const NEW_ATTEMPT_COST_MICROS = { build: 300_000, explanation: 20_000, research: 1_000_000 };

const GENERATED_LESSON_COST_MICROS = 200_000;

const MIND_MAP_COST_MICROS = 15_000;

const OUTLINE_COST_MICROS = 150_000;

/** Writing one practice question and checking its key, with its share of the call and its drawings. */
export const QUESTION_COST_MICROS = 12_500;

/** Voicing a listening recording, beside its questions. */
export const RECORDING_COST_MICROS = 50_000;

export const ESSAY_GRADE_COST_MICROS = 20_000;

export const TYPED_GRADE_COST_MICROS = 5000;

/** Costs are USD millionths; reusable content is free. */
const COST_MICROS: Record<Exclude<UsageKind, "codeRun" | "conversation">, number> = {
  assist: 5000,
  explanation: 20_000,
  goal: GOAL_COST_MICROS,
  lessonStart: GENERATED_LESSON_COST_MICROS,
  mindMap: MIND_MAP_COST_MICROS,
  outline: OUTLINE_COST_MICROS,
  tutorMessage: 5000,
  upload: 30_000,
};

/** How many times a guest who starts over gets their goal's place back (`releaseGuestSetup`). */
export const GUEST_START_OVERS = 2;

const DAILY_SPEND_BUDGET_MICROS: Record<EntitlementTier, number> = {
  free: 10_500_000,
  guest: 40_000_000,
  plus: 30_000_000,
};

const REUSABLE_KINDS = new Set<UsageKind>(["explanation", "lessonStart"]);

const EXAM_PREP_ACCESS: Record<EntitlementTier, { includesMockExams: boolean }> = {
  free: { includesMockExams: false },
  guest: { includesMockExams: false },
  plus: { includesMockExams: true },
};

export const FAIR_USE_SPACING_SECONDS = 300;

/** The tests that put a check on a skill. */
export function includesSkillTests(tier: EntitlementTier): boolean {
  return tier === "plus";
}

/** Shared guest AI budget per UTC day; exhaustion requires sign-up rather than spending another guest's allowance. */
export const GUEST_DAILY_SPEND_BUDGET_MICROS = 150_000_000;

export function getUsageRule({ kind, tier }: { kind: UsageKind; tier: EntitlementTier }) {
  return USAGE_RULES[tier][kind];
}

/** A plan's call lengths fit in one day of its call time; longer ones come with Plus. */
export function getLongestCallSeconds(tier: EntitlementTier): number {
  return getUsageRule({ kind: "conversation", tier }).daySeconds ?? 0;
}

export function getActiveGoalLimit(tier: EntitlementTier): number | null {
  return ACTIVE_GOAL_LIMITS[tier];
}

export function getDailySpendBudgetMicros(tier: EntitlementTier): number {
  return DAILY_SPEND_BUDGET_MICROS[tier];
}

/** A call's cost is its whole reservation, so every money cap admits the amount it reserves. */
export function getEstimatedCostMicros({
  generated,
  kind,
  seconds = 0,
}: {
  generated: boolean;
  kind: UsageKind;
  /** A call's talk time. */
  seconds?: number;
}): number {
  if (kind === "conversation") {
    return generated ? CALL_SITUATION_COST_MICROS : getLiveCallReservationMicros(seconds);
  }

  if (REUSABLE_KINDS.has(kind) && !generated) {
    return 0;
  }

  if (kind === "codeRun") {
    throw new Error("Code runs require a toolchain cost at admission");
  }

  return COST_MICROS[kind];
}

export function getExamPrepAccess(tier: EntitlementTier) {
  return EXAM_PREP_ACCESS[tier];
}
