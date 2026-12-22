import "server-only";
import { type z } from "zod";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { getPracticeAnswerScope } from "./_utils/practice-answer-scope";
import { startPracticeRound } from "./_utils/start-practice-round";
import { type mistakeIdeasInputSchema } from "./contract";

export async function acknowledgeMistakeIdeas(input: z.infer<typeof mistakeIdeasInputSchema>) {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" as const };
  }

  const { userId } = learner;
  const scope = await getPracticeAnswerScope({ ...input, learner });

  if (!scope) {
    return { status: "notFound" as const };
  }

  const started = await startPracticeRound({
    ideas: true,
    mistakeId: input.mistakeId,
    run: input,
    timeZone: scope.timeZone,
    userId,
  });

  return { status: started ? ("ready" as const) : ("notFound" as const) };
}
