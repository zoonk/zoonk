import { studentRoute } from "@/lib/lesson/student-route";
import { explainGivenAnswer } from "@zoonk/core/schools/ai/help-with-answer";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const POST = studentRoute({
  input: z.strictObject({ stepId: uuidSchema(), workId: uuidSchema() }),
  name: "studentExplanationRoute",
  refused: { status: "failed" },
  respond: async (sent) => {
    const explanation = await explainGivenAnswer(sent);
    return explanation ? { explanation, status: "explained" } : { status: "failed" };
  },
});
