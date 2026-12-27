import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { received } from "@zoonk/learn/_components/help-limit-notice";
import { slowDownEnd } from "@zoonk/learn/_components/slow-down-end";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { z } from "zod";
import { type LessonQuestionApiError } from "./lesson-question-api";
import { type LessonQuestionUsageRefusal } from "./lesson-question-usage";

const slowDownSchema = z.object({
  code: z.literal(LESSON_PLAYER_ERROR_CODES.slowDown),
  details: z.object({ retryAfterSeconds: z.number().int().min(0) }),
});

export const usageLimitSchema = z.object({
  availableAt: z.string().nullish(),
  period: z.enum(["day", "rolling30Days", "total"]),
  tier: z.enum(["free", "guest", "plus"]),
});

const limitReachedSchema = z.object({
  code: z.literal(LESSON_PLAYER_ERROR_CODES.usageLimitReached),
  details: z.object({ limit: usageLimitSchema }),
});

const signUpRequiredSchema = z.object({
  code: z.literal(LESSON_PLAYER_ERROR_CODES.signUpRequired),
});

const usageErrorSchema = z.object({
  error: z.discriminatedUnion("code", [slowDownSchema, limitReachedSchema, signUpRequiredSchema]),
});

export function getUsageRefusal(body: unknown): LessonQuestionUsageRefusal | null {
  const parsed = usageErrorSchema.safeParse(body);

  if (!parsed.success) {
    return null;
  }

  const { error } = parsed.data;

  if (error.code === LESSON_PLAYER_ERROR_CODES.signUpRequired) {
    return { kind: "signUpRequired" };
  }

  return error.code === LESSON_PLAYER_ERROR_CODES.slowDown
    ? { kind: "slowDown", retryAfterSeconds: error.details.retryAfterSeconds }
    : { kind: "usageLimit", ...error.details.limit };
}

export async function getRefusalError(response: Response): Promise<LessonQuestionApiError> {
  const { data: body } = await safeAsync<unknown>(() => response.json());
  const usage = getUsageRefusal(body);

  if (usage?.kind === "usageLimit") {
    return received(usage);
  }

  if (usage?.kind === "slowDown") {
    const opens = slowDownEnd(Date.now(), usage.retryAfterSeconds);
    return { ...usage, availableAt: new Date(opens).toISOString() };
  }

  if (usage) {
    return usage;
  }

  return response.status === httpStatus.paymentRequired
    ? { kind: "subscription" }
    : { kind: "unknown" };
}
