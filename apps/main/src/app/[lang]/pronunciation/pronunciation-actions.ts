"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { finishPronunciationRound } from "@zoonk/core/language/pronunciation/finish-pronunciation-round";
import { pronunciationRoundInputSchema } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";

export async function finishPronunciationRoundAction(
  roundId: string,
  input: { goalId: string; timeZone: string },
) {
  const parsed = pronunciationRoundInputSchema.safeParse(input);

  if (!parsed.success) {
    logRefusedInput("finishPronunciationRoundAction", parsed.error);
    return null;
  }

  const { data, error } = await safeAsync(() =>
    finishPronunciationRound({ input: parsed.data, roundId }),
  );

  if (error) {
    logError("[finishPronunciationRoundAction] Failed to count a round:", error);
    return null;
  }

  return data.status === "ready" ? data.result : null;
}
