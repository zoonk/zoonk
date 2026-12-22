import { answerMistakePractice } from "@zoonk/core/mistakes/answer-mistake-practice";
import { mistakePracticeAnswerInputSchema } from "@zoonk/core/mistakes/contract";
import { type MistakePracticeFeedback } from "@zoonk/learn/mistakes/mistake-practice-run";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

const mistakeIdSchema = uuidSchema();

export const POST = appPostRoute<{ mistakeId: string }>(
  "mistakePracticeAnswerRoute",
  async (request, { mistakeId }): Promise<MistakePracticeFeedback | "stale"> => {
    const input = mistakePracticeAnswerInputSchema.safeParse(await readJsonBody(request));

    if (!input.success || !mistakeIdSchema.safeParse(mistakeId).success) {
      await logRefusedInput("mistakePracticeAnswerRoute", input.error);
      return null;
    }

    const result = await answerMistakePractice({ input: input.data, mistakeId });

    if (result.status === "invalidItem" || result.status === "notFound") {
      return "stale";
    }

    return result.status === "ready" ? result.feedback : null;
  },
);
