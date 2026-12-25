import { USAGE_PERIODS } from "@zoonk/core/entitlements/contract";
import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { type HelpLimit, type MindMapLimit } from "@zoonk/learn/_components/help-limit-notice";
import { httpStatus } from "@zoonk/utils/http-status";
import { getNumber, getString, isJsonObject } from "@zoonk/utils/json";

const DEFAULT_RETRY_SECONDS = 60;

const REFUSED_STATUSES = new Set<number>([
  httpStatus.paymentRequired,
  httpStatus.forbidden,
  httpStatus.tooManyRequests,
]);

const LIMIT_RESOURCES = [
  "aiSpend",
  "chapterLessons",
  "generatedLessons",
  "lessonStart",
  "mindMap",
] as const;

export const REFUSED_LIMIT_TIERS = ["free", "guest", "plus"] as const;

function pick<Value extends string>(value: string | null, values: readonly Value[]) {
  return values.find((candidate) => candidate === value) ?? null;
}

function readTier({ limit, status }: { limit: unknown; status: number }) {
  const tier = pick(getString(limit, "tier"), REFUSED_LIMIT_TIERS);

  if (tier) {
    return tier;
  }

  if (status === httpStatus.forbidden) {
    return "guest";
  }

  return status === httpStatus.paymentRequired ? "free" : "plus";
}

function readLimitDetails(body: unknown) {
  const error = isJsonObject(body) ? body.error : null;
  const details = isJsonObject(error) ? error.details : null;
  return { details, error, limit: isJsonObject(details) ? details.limit : null };
}

export function readLimitResource(body: unknown): MindMapLimit["resource"] {
  const resource = getString(readLimitDetails(body).limit, "resource");
  return pick(resource, LIMIT_RESOURCES) ?? undefined;
}

export function readRefusedLimit({
  body,
  status,
}: {
  body: unknown;
  status: number;
}): HelpLimit | null {
  if (!REFUSED_STATUSES.has(status)) {
    return null;
  }

  const { details, error, limit } = readLimitDetails(body);

  if (getString(error, "code") === LESSON_PLAYER_ERROR_CODES.signUpRequired) {
    return { status: "signUpRequired" };
  }

  if (getString(error, "code") === LESSON_PLAYER_ERROR_CODES.slowDown) {
    return {
      retryAfterSeconds: getNumber(details, "retryAfterSeconds") ?? DEFAULT_RETRY_SECONDS,
      status: "slowDown",
    };
  }

  const period = pick(getString(limit, "period"), USAGE_PERIODS) ?? "day";
  const tier = readTier({ limit, status });

  // Read from a response just received: the moment tells a server clock behind this device's.
  return period === "rolling30Days"
    ? {
        availableAt: getString(limit, "availableAt"),
        period,
        receivedAt: Date.now(),
        status: "limitReached",
        tier,
      }
    : { period, status: "limitReached", tier };
}
