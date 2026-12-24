import "server-only";
import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import {
  type PracticeStop,
  writePracticeSituation,
} from "@zoonk/ai/tasks/practice/write-practice-situation";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { settleHoldInWrite } from "../brands/billing/holds";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { type TeamsAnswer, notThere, refuse } from "../teams/access/teams-answer";
import { eraseRuns } from "./_utils/erase-runs";
import { runOwn } from "./_utils/run-own";
import { payForRun } from "./may-practice";
import { startMood } from "./mood";
import { type RunPage } from "./practice-run";
import { pickScene } from "./scene";
import { closeOpenRuns } from "./start-practice";

const MAX_WORDS = 1000;

export const ownSituationInput = z.strictObject({
  description: z.string().trim().min(1).max(MAX_WORDS),
  offer: z.string().trim().max(MAX_WORDS),
  reaction: z.string().trim().max(MAX_WORDS),
  /** Made by the device, so a press sent twice writes one. */
  runId: uuidSchema(),
});

/**
 * Sets the money aside and keeps the place of one of somebody's own, before a word is written. What they typed
 * isn't kept. For `startOwnSituation` alone.
 */
export const claimOwnSituation = defineOwnChange({
  input: ownSituationInput.pick({ runId: true }),
  name: "claimOwnSituation",
  output: z.object({ holdId: z.string().nullable(), language: z.string(), userId: z.string() }),
  run: async ({ actor, db, now, tx }, { runId }) => {
    const [company, person, taken] = await Promise.all([
      db.teamsCompany.findFirst(),
      db.teamsPerson.findFirst(),
      db.practiceRun.findFirst({ where: { id: runId } }),
    ]);

    if (taken) {
      return refuse("busy");
    }

    await closeOpenRuns({ actor, db, now, tx });

    // Ended until its page is written, so one that fails is never found open.
    const run = await db.practiceRun.create({
      data: { channel: "chat", endedAt: now, ending: "dropped", id: runId, page: {} },
    });

    await payForRun({ actor, db, now, run, tx });
    const paid = await db.practiceRun.findFirst({ where: { id: runId } });

    return {
      holdId: paid?.holdId ?? null,
      language: person?.language ?? company?.languages[0] ?? "en",
      userId: actor.userId,
    };
  },
});

/** Opens it with its page, or forgets it when there's none. For `startOwnSituation` alone. */
export const fillOwnSituation = defineOwnChange({
  input: z.strictObject({
    language: z.string(),
    page: practicePageSchema.nullable(),
    runId: uuidSchema(),
  }),
  name: "fillOwnSituation",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db, tx }, { language, page, runId }) => {
    const run = await db.practiceRun.findFirst({ where: { ending: "dropped", id: runId } });
    const isFilled = (await db.practiceLine.count({ where: { runId } })) > 0;

    if (!run || isFilled) {
      return notThere();
    }

    if (!page) {
      await eraseRuns(db, [run]);

      if (run.holdId) {
        await settleHoldInWrite(tx, run.holdId);
      }

      return { runId };
    }

    const scene = pickScene({ page, timesBefore: 0 });
    const { mood } = startMood({ isHard: false, starts: scene.starts });
    const filled: RunPage = { isHard: false, language, scene };

    await db.practiceRun.updateMany({
      data: { endedAt: null, ending: null, mood, page: filled },
      where: { id: runId },
    });

    await db.practiceLine.create({
      data: { mood, position: 0, runId, side: "other", words: scene.opening },
    });

    return { runId };
  },
});

function toFirstName(name: string): string {
  return name.split(/\s/u)[0] ?? name;
}

/**
 * "Bring tomorrow's conversation": turns what somebody typed into a practice of their own, which nobody at the
 * company can tell exists. `stop` says why there's none, such as a layoff, which is never made up from a sentence.
 */
export async function startOwnSituation({
  company,
  ...sent
}: z.output<typeof ownSituationInput> & { company: string }): Promise<
  TeamsAnswer<{ runId: string; stop: PracticeStop | null }>
> {
  const { description, offer, reaction, runId } = sent;
  const claimed = await runOwn({ capability: claimOwnSituation, company, sent: { runId } });

  if (claimed.status !== "ready") {
    return claimed;
  }

  const { holdId, language, userId } = claimed.data;

  const fill = (page: z.output<typeof practicePageSchema> | null) =>
    runOwn({ capability: fillOwnSituation, company, sent: { language, page, runId } });

  const { data } = await writePracticeSituation({
    analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
    description,
    language,
    own: { offer, reaction },
  }).catch(async (error: unknown) => {
    await fill(null);
    throw error;
  });

  const page = data.page && {
    ...data.page,
    person: { ...data.page.person, name: toFirstName(data.page.person.name) },
  };

  const filled = await fill(page);

  return filled.status === "ready" ? { data: { runId, stop: data.stop }, status: "ready" } : filled;
}
