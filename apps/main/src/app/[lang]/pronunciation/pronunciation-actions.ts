"use server";

import { finishPronunciationRound } from "@zoonk/core/language/pronunciation/finish-pronunciation-round";
import { pronunciationRoundInputSchema } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";

export async function finishPronunciationRoundAction(
  roundId: string,
  input: { goalId: string; timeZone: string },
) {
  const parsed = pronunciationRoundInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("finishPronunciationRoundAction", parsed.error);
    return null;
  }

  const { data, error } = await safeAsync(() =>
    finishPronunciationRound({ input: parsed.data, roundId }),
  );

  if (error) {
    reportFailure("Failed to count a pronunciation round", {
      error,
      key: "finishPronunciationRoundAction",
    });

    return null;
  }

  return data.status === "ready" ? data.result : null;
}
