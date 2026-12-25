import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SharedPlan } from "../library/library-contract";
import { readOwnPlan, toClassContent } from "../teaching/own-plan";

/** One step of the class's plan, with only what students read. */
export const boardStepSchema = z.object({
  board: z.string().nullable(),
  language: z.string(),
  minutes: z.int(),
  say: z.string().nullable(),
  title: z.string(),
});

/** A step of the class as its teacher changed it. Null when the plan isn't this class's. */
export async function readBoardStep({
  at,
  classSubjectId,
  db,
  plan: { content, itemIds, language },
  sessionId,
}: {
  at: number;
  classSubjectId: string;
  db: SchoolsDb;
  plan: SharedPlan;
  sessionId: string;
}): Promise<{ length: number; step: z.output<typeof boardStepSchema> } | null> {
  const session = await db.query.classSessions.findFirst({ where: { id: sessionId } });

  if (
    session?.classSubjectId !== classSubjectId ||
    !session.itemIds.some((id) => itemIds.includes(id))
  ) {
    return null;
  }

  const own = readOwnPlan(session.ownPlan).content;
  const { steps } = toClassContent({ content, own }).plan;
  const step = steps[at];

  return step
    ? {
        length: steps.length,
        step: {
          board: step.board,
          language,
          minutes: step.minutes,
          say: step.say,
          title: step.title,
        },
      }
    : null;
}
