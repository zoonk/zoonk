import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";

/** Only the copy's inputs travel in the address. */
export const LESSON_LIMIT_PARAM = "limit";

const SLOW_DOWN_PREFIX = "slow-down-";
const FREE_LESSONS_USED_PREFIX = "free-opens-";
/** A company's month is full, for somebody whose company pays for what they learn. */
const WAIT_PREFIX = "wait-opens-";
const SIGN_UP_REQUIRED = "sign-up";

export function toLessonLimitParam(limit: LessonLimit): string {
  if (limit.status === "slowDown") {
    return `${SLOW_DOWN_PREFIX}${Math.max(0, Math.round(limit.retryAfterSeconds))}`;
  }

  if (limit.status === "signUpRequired") {
    return SIGN_UP_REQUIRED;
  }

  if ("availableAt" in limit) {
    const prefix = limit.tier === "plus" ? WAIT_PREFIX : FREE_LESSONS_USED_PREFIX;
    return `${prefix}${Date.parse(limit.availableAt ?? "") || 0}`;
  }

  return limit.tier === "free" ? "free-day" : limit.tier;
}

const SLOW_DOWN_PATTERN = /^slow-down-(?<seconds>\d+)$/u;

function readSlowDown(value: string): LessonLimit | null {
  const seconds = SLOW_DOWN_PATTERN.exec(value)?.groups?.seconds;
  return seconds ? { retryAfterSeconds: Number(seconds), status: "slowDown" } : null;
}

const OPENS_PATTERN = /^(?<tier>free|wait)-opens-(?<opens>\d+)$/u;

function readOpeningLimit(value: string): LessonLimit | null {
  const { opens, tier } = OPENS_PATTERN.exec(value)?.groups ?? {};
  const date = new Date(Number(opens ?? Number.NaN));

  // A number in the address past what a Date holds is no date, the same as no number.
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return {
    availableAt: date.toISOString(),
    period: "rolling30Days",
    status: "limitReached",
    tier: tier === "wait" ? "plus" : "free",
  };
}

/** A guest's limit is over once they have an account, though the address they come back to still has it. */
export function readLessonLimitParam({
  isGuest,
  value,
}: {
  isGuest: boolean;
  value: unknown;
}): LessonLimit | null {
  if (typeof value !== "string") {
    return null;
  }

  switch (value) {
    case "free-day":
      return { status: "limitReached", tier: "free" };
    case "guest":
      return isGuest ? { status: "limitReached", tier: "guest" } : null;
    case "plus":
      return { status: "limitReached", tier: "plus" };
    case SIGN_UP_REQUIRED:
      return isGuest ? { status: "signUpRequired" } : null;
    default:
      return readSlowDown(value) ?? readOpeningLimit(value);
  }
}
