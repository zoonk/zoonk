import { type TeamsOwnAnswer } from "@zoonk/db";
import { z } from "zod";

/**
 * `unmarked`: only a reader could judge it and none did, so the lesson's own answer shows and it counts as
 * answered. `practice`: a second go, or an activity nobody marks.
 */
export const VERDICTS = ["practice", "right", "unmarked", "wrong"] as const;

export type OwnVerdict = (typeof VERDICTS)[number];

const savedVerdictSchema = z.object({ verdict: z.enum(VERDICTS) });

/** How a saved answer went, without the lesson player, which reads the answer itself. */
export function readVerdict({ answer }: Pick<TeamsOwnAnswer, "answer">): OwnVerdict {
  return savedVerdictSchema.parse(answer).verdict;
}

export function isMarked({ verdict }: { verdict: OwnVerdict }): boolean {
  return verdict === "right" || verdict === "wrong";
}
