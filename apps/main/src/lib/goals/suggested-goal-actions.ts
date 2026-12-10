"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { respondToSuggestedGoal } from "@zoonk/core/goals/suggestions/respond-to-suggested-goal";
import {
  type SuggestedGoalView,
  suggestedGoalAnswerSchema,
} from "@zoonk/core/goals/suggestions/suggested-goal-contract";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

const answerInputSchema = suggestedGoalAnswerSchema.extend({ suggestionId: uuidSchema() });

export async function answerSuggestedGoalAction(input: {
  status: "accepted" | "dismissed";
  suggestionId: string;
}): Promise<SuggestedGoalView | null> {
  const parsed = answerInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("answerSuggestedGoalAction", parsed.error);
    return null;
  }

  const { data: result, error } = await safeAsync(() =>
    respondToSuggestedGoal({
      input: { status: parsed.data.status },
      suggestionId: parsed.data.suggestionId,
    }),
  );

  if (error) {
    reportFailure("Failed to answer a suggested goal", { error, key: "answerSuggestedGoalAction" });
    return null;
  }

  return result.status === "updated" ? result.suggestedGoal : null;
}
