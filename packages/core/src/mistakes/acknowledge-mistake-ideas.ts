import "server-only";
import { type z } from "zod";
import { getSession } from "../users/get-session";
import { getPracticeAnswerScope } from "./_utils/practice-answer-scope";
import { startPracticeRound } from "./_utils/start-practice-round";
import { type mistakeIdeasInputSchema } from "./contract";

export async function acknowledgeMistakeIdeas(input: z.infer<typeof mistakeIdeasInputSchema>) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  const userId = session.user.id;
  const scope = await getPracticeAnswerScope({ ...input, userId });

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
