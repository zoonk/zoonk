import "server-only";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askApi } from "../follow-ups/ask-api";
import { type LiveCallDeadlineScheduler } from "./live-call-contract";

export const liveCallDeadlineSchema = z.strictObject({
  connectionId: uuidSchema(),
  deadlineAt: z.coerce.date(),
});

/** Somebody is waiting to talk meanwhile. */
const TIMEOUT_MS = 10 * MS_PER_SECOND;

/**
 * For an app that runs no workflows. It answers once the run that ends the call has started, and throws
 * otherwise, so no call is on without its end.
 */
export const askForLiveCallDeadline: LiveCallDeadlineScheduler = (input) =>
  askApi({ input, path: "live-call-deadline", timeoutMs: TIMEOUT_MS });
