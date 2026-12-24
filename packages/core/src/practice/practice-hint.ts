import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { type TeamsAnswer, notThere, refuse } from "../teams/access/teams-answer";
import { runOwn } from "./_utils/run-own";
import { lastState, playRun, readRun } from "./practice-run";

/**
 * One hint for somebody stuck, only when they ask: the first of the page's three goals still to do. Our rules know
 * which, so it costs nothing. Whoever started hard gets none.
 */
export const seePracticeHint = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "seePracticeHint",
  /** Null when all three are done and the other person still isn't sure. */
  output: z.object({ goal: z.string().nullable() }),
  run: async ({ db }, { runId }) => {
    const open = await readRun(db, runId);
    const { page, run } = open;

    if (run.channel === "colleague") {
      return notThere();
    }

    if (run.endedAt) {
      return refuse("ended");
    }

    if (page.isHard) {
      return refuse("startedHard");
    }

    const { goals } = lastState(playRun(open));
    // One they went against can't be done anymore, so saying it again helps nobody.
    const next = goals.findIndex(({ brokenAt, metAt }) => metAt === null && brokenAt === null);

    return { goal: page.scene.goals[next] ?? null };
  },
});

/** For a chat or a call, a company's or a visitor's. */
export function readHint({
  company,
  runId,
}: {
  company: string;
  runId: string;
}): Promise<TeamsAnswer<z.output<typeof seePracticeHint.output>>> {
  return runOwn({ capability: seePracticeHint, company, sent: { runId } });
}
