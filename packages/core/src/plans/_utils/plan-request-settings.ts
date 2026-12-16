import "server-only";
import {
  type PlanChangeReason,
  type PlanChangeRequest,
} from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { checkMockTurns } from "../../sets/_utils/dated-mocks";
import { addDays, fromIsoDate, toIsoDate } from "../path/plan-date";
import { isReviewOff, readPracticeAmount } from "../path/study-choices";
import { type PlanOperation } from "../plan-contract";
import { type PlanContext } from "./plan-context";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAYS_PER_WEEK = 7;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

/**
 * The learner's own date for a day the buddy passed on: `today`, `tomorrow`, the next weekday of
 * that name (today included) or a date. Null for anything else.
 */
export function resolveRequestDay({ day, today }: { day: string; today: Date }): string | null {
  const word = day.trim().toLowerCase();

  if (word === "today") {
    return toIsoDate(today);
  }

  if (word === "tomorrow") {
    return toIsoDate(addDays(today, 1));
  }

  const weekday = WEEKDAYS.indexOf(word);

  if (weekday !== -1) {
    return toIsoDate(addDays(today, (weekday - today.getUTCDay() + DAYS_PER_WEEK) % DAYS_PER_WEEK));
  }

  return ISO_DATE.test(word) && toIsoDate(fromIsoDate(word)) === word ? word : null;
}

export type Resolved =
  | { dates?: string[]; datesLeftOut?: string[]; operation: PlanOperation }
  | { reason: PlanChangeReason };

export type Facts = {
  context: PlanContext;
  /** The exam's paper days in order, read once for the dated mocks. */
  paperDays: () => Promise<(number | null)[]>;
};

/** A day that has passed, or one no date can be made of, holds nothing: it's not a later day. */
function resolveUntil({ day, today }: { day: string | null; today: Date }) {
  if (day === null) {
    return { until: null };
  }

  const until = resolveRequestDay({ day, today });
  return until && until >= toIsoDate(today) ? { until } : null;
}

function resolvePractice({ context }: Facts, request: PlanChangeRequest): Resolved {
  const { settings } = context.state;
  const held = resolveUntil({ day: request.until, today: context.today });

  if (!request.amount || !held) {
    return { reason: "invalid" };
  }

  const current = readPracticeAmount({ settings, today: context.today });

  if (current === request.amount && settings.practice.until === held.until) {
    return { reason: "alreadySet" };
  }

  return { operation: { amount: request.amount, kind: "setPractice", until: held.until } };
}

function resolveReview({ context }: Facts, request: PlanChangeRequest): Resolved {
  const { settings } = context.state;
  const held = resolveUntil({ day: request.until, today: context.today });

  if (request.off === null || !held) {
    return { reason: "invalid" };
  }

  const off = isReviewOff({ settings, today: context.today });

  if (off === request.off && (!off || settings.review.until === held.until)) {
    return { reason: "alreadySet" };
  }

  return {
    operation: { kind: "setReview", off: request.off, until: request.off ? held.until : null },
  };
}

function resolveMockCadence({ context }: Facts, request: PlanChangeRequest): Resolved {
  if (context.goal.kind !== "exam") {
    return { reason: "notExam" };
  }

  if (!request.mockCadence) {
    return { reason: "invalid" };
  }

  return context.state.settings.mocks.cadence === request.mockCadence
    ? { reason: "alreadySet" }
    : { operation: { cadence: request.mockCadence, kind: "setMockCadence" } };
}

/**
 * Each day the learner named gets the exam's whole paper: a multi-day exam's days in order, the
 * first named day on its first day; a one-day exam's paper on every day. A day in the exam's last
 * days gets none, since a full paper there would take the place of rest.
 */
async function resolveMockTurns(facts: Facts, request: PlanChangeRequest): Promise<Resolved> {
  const { context } = facts;

  if (context.goal.kind !== "exam") {
    return { reason: "notExam" };
  }

  const today = toIsoDate(context.today);

  const dates = [
    ...new Set(
      (request.days ?? []).flatMap((day) => resolveRequestDay({ day, today: context.today }) ?? []),
    ),
  ]
    .filter((date) => date >= today)
    .toSorted();

  const paperDays = await facts.paperDays();
  const [firstDay = null] = paperDays;

  const checks = await Promise.all(
    dates.map((from) =>
      checkMockTurns({
        goal: context.goal,
        today: context.today,
        turns: [{ day: firstDay, from }],
      }),
    ),
  );

  const allowed = dates.filter((_, index) => checks[index] === null);

  if (dates.length === 0) {
    return { reason: "invalid" };
  }

  if (allowed.length === 0) {
    return { reason: checks.includes("plusRequired") ? "plusRequired" : "tooCloseToExam" };
  }

  const left = dates.filter((date) => !allowed.includes(date));

  return {
    dates: allowed,
    ...(left.length > 0 && { datesLeftOut: left }),
    operation: {
      kind: "addMockTurns",
      turns: allowed.map((from, index) => ({
        day: paperDays[index % paperDays.length] ?? null,
        from,
      })),
    },
  };
}

const SETTING_RESOLVERS: Partial<
  Record<
    PlanChangeRequest["kind"],
    (facts: Facts, request: PlanChangeRequest) => Promise<Resolved> | Resolved
  >
> = {
  addMockTurns: resolveMockTurns,
  setMockCadence: resolveMockCadence,
  setPractice: resolvePractice,
  setReview: resolveReview,
};

/** The resolver for a change to how sets end or when mocks come; undefined for any other kind. */
export function findSettingResolver(kind: PlanChangeRequest["kind"]) {
  return SETTING_RESOLVERS[kind];
}
