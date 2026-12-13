import { reportFailure } from "@zoonk/utils/logger";
import { errors, quietServerError } from "./api-errors";

/** The run store didn't answer: the client may ask again, so the answer is a retryable 503. */
export function answerUnreadableRun(error: unknown): Response {
  reportFailure("Reading a workflow run failed", { error });
  return quietServerError(errors.serviceUnavailable());
}
