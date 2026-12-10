"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { type ChallengeDestination } from "@zoonk/core/checkpoints/challenge-contract";
import { type StartChallengeResult, startChallenge } from "@zoonk/core/checkpoints/start-challenge";
import { studyBlockStartInputSchema } from "@zoonk/core/sessions/contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

const planItemIdSchema = uuidSchema();

/** Start may save today's session before it refuses, so no outcome means nothing was saved. */
export async function startChallengeAction(
  planItemId: unknown,
  timeZone: unknown,
  afterWriting: unknown = false,
): Promise<
  | ChallengeDestination
  | Extract<StartChallengeResult, { status: "earlierFirst" | "needsChoice" }>
  | "blockFinished"
  | "notToday"
  | "plusRequired"
  | "preparing"
  | "questionsNeeded"
  | null
> {
  const id = planItemIdSchema.safeParse(planItemId);
  const input = studyBlockStartInputSchema.safeParse({ afterWriting, timeZone });

  if (!id.success || !input.success) {
    logRefusedInput("startChallengeAction", id.error ?? input.error);
    return null;
  }

  const result = await startChallenge({ input: input.data, planItemId: id.data });

  if (
    result.status === "blockFinished" ||
    result.status === "notToday" ||
    result.status === "plusRequired" ||
    result.status === "preparing" ||
    result.status === "questionsNeeded"
  ) {
    return result.status;
  }

  if (result.status === "needsChoice") {
    return result;
  }

  return result.status === "ready" ? result.destination : null;
}
