import { httpStatus } from "@zoonk/utils/http-status";
import { type z } from "zod";
import { type LessonQuestionApiError } from "./lesson-question-api";
import { type usageLimitSchema } from "./lesson-question-refusal";

export type LessonQuestionUsageRefusal =
  | { kind: "signUpRequired" }
  | {
      /** When asking opens again: the server's wait, counted from when this device received it. */
      availableAt?: string;
      kind: "slowDown";
      retryAfterSeconds: number;
    }
  | ({ kind: "usageLimit"; receivedAt?: number } & z.infer<typeof usageLimitSchema>);

const REFUSAL_STATUSES = new Set<number>([
  httpStatus.forbidden,
  httpStatus.paymentRequired,
  httpStatus.tooManyRequests,
]);

const USAGE_REFUSAL_KINDS = new Set(["signUpRequired", "slowDown", "usageLimit"]);

export function isUsageRefusal(
  error: LessonQuestionApiError | null | undefined,
): error is LessonQuestionUsageRefusal {
  return Boolean(error && USAGE_REFUSAL_KINDS.has(error.kind));
}

export function isRefusal(response: Response): boolean {
  return REFUSAL_STATUSES.has(response.status);
}
