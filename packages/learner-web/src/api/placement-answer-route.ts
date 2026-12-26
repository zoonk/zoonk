import { answerPlacementQuestion } from "@zoonk/core/learner/placement/answer-placement-question";
import { placementAnswerInputSchema } from "@zoonk/core/learner/placement/placement-contract";
import { type PlacementOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { appPostRoute, readJsonBody } from "../lib/http/app-post-route";
import { logRefusedInput } from "../lib/refused-input";
import { toPlacementOutcome } from "../onboarding/placement-outcome";

const goalIdSchema = uuidSchema();

export const POST = appPostRoute<{ goalId: string }>(
  "placementAnswerRoute",
  async (request, { goalId }): Promise<PlacementOutcome> => {
    const input = placementAnswerInputSchema.safeParse(await readJsonBody(request));

    if (!input.success || !goalIdSchema.safeParse(goalId).success) {
      await logRefusedInput("placementAnswerRoute", input.error);
      return { status: "failed" };
    }

    const result = await answerPlacementQuestion({ goalId, input: input.data });
    return result.status === "ready" ? toPlacementOutcome(result.placement) : { status: "failed" };
  },
);
