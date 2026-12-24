import "server-only";
import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { runTeamsCapability } from "../teams/access/run-teams-capability";
import { type TeamsAnswer } from "../teams/access/teams-answer";
import { runOwn } from "./_utils/run-own";
import { runPageSchema } from "./practice-run";
import { pickScene } from "./scene";
import { seeSituationPage } from "./situations";
import { openRun } from "./start-practice";

export const tryInput = z.strictObject({
  channel: z.enum(["phone", "chat"]),
  isHard: z.boolean(),
  situationId: uuidSchema(),
});

/**
 * Opens a practice with a page somebody is still writing. It's one of their own: no list, count or topic of the
 * company's has it, and it's gone after 30 days. For `startTry` alone, which read the page as whoever may.
 */
export const openTry = defineOwnChange({
  input: tryInput.extend({ language: z.string(), page: practicePageSchema }),
  name: "openTry",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ actor, db, now, tx }, { channel, isHard, language, page, situationId }) => {
    const own = await db.practiceRun.findMany({ where: { copiedFromId: null, situationId: null } });

    const timesBefore = own.filter(
      (run) => runPageSchema.safeParse(run.page).data?.tryOf === situationId,
    ).length;

    // Another secret each time, and always the person on the page they wrote.
    return openRun({
      actor,
      data: { channel, situationId: null, workId: null },
      db,
      now,
      page: { isHard, language, scene: pickScene({ page, timesBefore }), tryOf: situationId },
      tx,
    });
  },
});

/** Whoever writes a situation talks to it before anybody gets it, a draft included. */
export async function startTry({
  company,
  ...sent
}: z.output<typeof tryInput> & { company: string }): Promise<TeamsAnswer<{ runId: string }>> {
  const { situationId } = sent;

  const seen = await runTeamsCapability({
    capability: seeSituationPage,
    company,
    sent: { situationId },
  });

  if (seen.status !== "ready") {
    return seen;
  }

  const { language, page } = seeSituationPage.output.parse(seen.data);
  return runOwn({ capability: openTry, company, sent: { ...sent, language, page } });
}
