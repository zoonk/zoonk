import {
  CEFR_LEVELS,
  type CefrLevel,
  MAX_CEFR_SCORE,
  formatCefrScore,
  parseCefrScore,
  toCefrLevel,
} from "@zoonk/utils/cefr";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { getTestStartingLevel } from "../levels/skill-level-rules";

/** Why a learner studies a language, in the order the reason question lists them. */
export const LANGUAGE_REASONS = [
  "travel",
  "talk",
  "work",
  "fluent",
  "certificate",
  "other",
] as const;

export type LanguageReason = (typeof LANGUAGE_REASONS)[number];

/** The levels a learner can aim for, each the level a reason needs. */
export const LANGUAGE_AIMS = ["A2", "B1", "B2", "C1"] as const satisfies readonly CefrLevel[];

export type LanguageAim = (typeof LANGUAGE_AIMS)[number];

const HALF_STEP = 0.5;

/** A test's `planningStart` for a learner past A1, whose plan starts at A2. */
export const A2_START = CEFR_LEVELS.indexOf("A2");

/** A certificate names no level: its exam decides what the plan aims for. */
const REASON_AIMS: Readonly<Record<LanguageReason, LanguageAim | null>> = {
  certificate: null,
  fluent: "C1",
  other: "B1",
  talk: "B1",
  travel: "A2",
  work: "B2",
};

/**
 * Cambridge English's guided learning hours (support.cambridgeenglish.org), the middle of each
 * range; A1, which it doesn't list, at half of A2. They count practice too.
 */
const GUIDED_HOURS: Readonly<Record<CefrLevel, number>> = {
  A1: 95,
  A2: 190,
  B1: 375,
  B2: 550,
  C1: 750,
  C2: 1100,
};

/**
 * The CEFR label each level a learner can say stands for; `none` is below A1. `basic` reads "A few
 * words": a learner partway into the basics, so their plan keeps A1 and A2. `conversational` has A1's
 * set phrases behind them, so theirs starts at A2.
 */
const OWN_LEVELS: Readonly<Record<string, string | null>> = {
  advanced: "C1",
  basic: "A1",
  conversational: "A1+",
  intermediate: "B1",
  none: null,
};

export function isLanguageReason(value: unknown): value is LanguageReason {
  return LANGUAGE_REASONS.some((reason) => reason === value);
}

/** The aim a label like "B1+" sits in, to match it with a choice; null outside the aims. */
export function toLanguageAimBand(label: unknown): LanguageAim | null {
  const score = parseCefrScore(label);
  const band = score === null ? null : toCefrLevel(score);
  return isLanguageAim(band) ? band : null;
}

export function getReasonAim(reason: LanguageReason): LanguageAim | null {
  return REASON_AIMS[reason];
}

export function isLanguageAim(value: unknown): value is LanguageAim {
  return LANGUAGE_AIMS.some((aim) => aim === value);
}

export function getCefrHours(score: number): number {
  const level = Math.floor(score);
  const below = GUIDED_HOURS[toCefrLevel(level)];
  const above = level + 1 <= MAX_CEFR_SCORE ? GUIDED_HOURS[toCefrLevel(level + 1)] : below;

  return below + (above - below) * (score - level);
}

/** The level a language plan starts at: a band's first, or A2 for a learner past A1. */
export type LanguageStart = "A1" | "A2" | "B1" | "C1";

export function getLanguageStart(hours: number): LanguageStart {
  if (hours >= GUIDED_HOURS.B2) {
    return "C1";
  }

  if (hours >= GUIDED_HOURS.A2) {
    return "B1";
  }

  return hours > GUIDED_HOURS.A1 ? "A2" : "A1";
}

/**
 * Where a test's result starts a plan. It never starts one at A2 by itself: a newcomer's lucky
 * answers reach that far, and would cost them their greetings.
 */
export function getPlanningStart(score: number): number {
  const start = getLanguageStart(getCefrHours(score));
  return CEFR_LEVELS.indexOf(start === "A2" ? "A1" : start);
}

/** The level a learner has behind them when their plan starts at `planningStart`. */
export function getReachedScore(planningStart: number): number {
  return planningStart === A2_START ? HALF_STEP : Math.max(0, planningStart - 1);
}

/** A level the learner said (`basic`) or a CEFR label, as a CEFR score; null below A1 or unknown. */
export function getStatedLanguageScore(level: unknown): number | null {
  const own = typeof level === "string" ? OWN_LEVELS[level] : undefined;
  return own === undefined ? parseCefrScore(level) : parseCefrScore(own);
}

/** Hours already behind a learner at `level`: a CEFR label, or the level they said (`basic`). */
export function getStartHours(level: unknown): number | null {
  const score = getStatedLanguageScore(level);

  if (score !== null) {
    return getCefrHours(score);
  }

  return level === "none" ? 0 : null;
}

function getPlacedHours(details: Record<string, unknown>): number | null {
  const test = isJsonObject(details.levelTest) ? details.levelTest : {};
  const { planningStart } = test;

  if (planningStart === A2_START) {
    return getCefrHours(getReachedScore(A2_START));
  }

  const placed = typeof planningStart === "number" ? planningStart : getTestStartingLevel(details);

  return placed === null ? getStartHours(details.level) : getCefrHours(placed);
}

/**
 * What a language goal aims for, as its CEFR label: the level the learner picked, or the one their
 * words named, half bands included ("B1+"). An aim the learner is already at, such as a trip's A2
 * for someone who studied it before, rises to the first aim past where their plan starts.
 */
export function readLanguageAim(details: Record<string, unknown>): string | null {
  const score = parseCefrScore(details.targetScore) ?? parseCefrScore(details.targetLevel);

  if (score === null) {
    return null;
  }

  const placed = getPlacedHours(details) ?? 0;

  if (getCefrHours(score) > placed) {
    return formatCefrScore(score);
  }

  const next = LANGUAGE_AIMS.find((aim) => GUIDED_HOURS[aim] > placed);
  return next ?? formatCefrScore(Math.max(score, CEFR_LEVELS.indexOf("C1")));
}

export type LanguageAimChoice = {
  aim: LanguageAim;
  /** Hours of study left to reach it from the learner's level; from scratch when it isn't known. */
  hours: number;
};

export type LanguageAimView = {
  /** The aim's band, matching one of `choices` when it's among them. */
  aim: CefrLevel | null;
  /** The aim as the rest of the plan names it, half bands included ("B1+"). */
  label: string | null;
  /** The language the aim is a level of. */
  targetLanguage: string | null;
  /** The aims above the learner's level, lowest first. */
  choices: LanguageAimChoice[];
};

/** Language goals only: the reason question's choices, and the aim the time question shows. */
export type OnboardingLanguageAim = LanguageAimView & { reasons: readonly LanguageReasonView[] };

export type LanguageReasonView = {
  aim: LanguageAim | null;
  /** Hours of study from scratch; null for a certificate. */
  hours: number | null;
  reason: LanguageReason;
};

export function toLanguageAimView({
  details,
  targetLanguage,
}: {
  details: Record<string, unknown>;
  targetLanguage: string | null;
}): LanguageAimView {
  const start = getPlacedHours(details) ?? 0;
  const label = readLanguageAim(details);
  const score = parseCefrScore(label);

  return {
    aim: score === null ? null : toCefrLevel(score),
    choices: LANGUAGE_AIMS.flatMap((aim) => {
      const hours = Math.round(GUIDED_HOURS[aim] - start);
      return hours > 0 ? [{ aim, hours }] : [];
    }),
    label,
    targetLanguage,
  };
}

export const LANGUAGE_REASON_VIEWS: readonly LanguageReasonView[] = LANGUAGE_REASONS.map(
  (reason) => {
    const aim = getReasonAim(reason);
    return { aim, hours: aim ? GUIDED_HOURS[aim] : null, reason };
  },
);

/** The goal's details aiming for `aim`; null when they already do. */
export function withLanguageAim({
  aim,
  details,
}: {
  aim: string | null;
  details: JsonObject;
}): JsonObject | null {
  if (readLanguageAim(details) === aim) {
    return null;
  }

  const { targetLevel: _level, targetScore: _score, ...rest } = details;
  return aim === null ? rest : { ...rest, targetScore: aim };
}
