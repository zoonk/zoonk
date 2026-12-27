import { answerLanguageLevelTest } from "@zoonk/core/language/level-test/answer-language-level-test";
import {
  type LanguageLevelTestView,
  levelTestAnswerInputSchema,
} from "@zoonk/core/language/level-test/level-test-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { appPostRoute, readJsonBody } from "../lib/http/app-post-route";
import { logRefusedInput } from "../lib/refused-input";

const goalIdSchema = uuidSchema();

export const POST = appPostRoute<{ goalId: string }>(
  "levelTestAnswerRoute",
  async (request, { goalId }): Promise<LanguageLevelTestView | null> => {
    const input = levelTestAnswerInputSchema.safeParse(await readJsonBody(request));

    if (!input.success || !goalIdSchema.safeParse(goalId).success) {
      await logRefusedInput("levelTestAnswerRoute", input.error);
      return null;
    }

    const result = await answerLanguageLevelTest({ goalId, input: input.data });
    return result.status === "ready" ? result.test : null;
  },
);
