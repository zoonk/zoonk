import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import "server-only";
import {
  type PracticeStop,
  writePracticeSituation,
} from "@zoonk/ai/tasks/practice/write-practice-situation";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { payOnceMade, settleHoldInWrite } from "../brands/billing/charges";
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
  runId: uuidSchema(),
});

/** What they typed isn't kept. */
const claimOwnSituation = defineOwnChange({
  input: ownSituationInput.pick({ runId: true }),
  name: "claimOwnSituation",
  output: z.object({ holdId: z.string().nullable(), language: z.string(), userId: z.string() }),
  run: async ({ actor, db, now, tx }, { runId }) => {
    // Before any practice of theirs is closed, as `openRun` does, or the two would wait for each other.
    await tx.execute(sql`SELECT 1 FROM users WHERE id = ${actor.userId}::uuid FOR NO KEY UPDATE`);

    const [company, person, taken] = await Promise.all([
      db.query.teamsCompanies.findFirst(),
      db.query.teamsPeople.findFirst(),
      db.query.practiceRuns.findFirst({ where: { id: runId } }),
    ]);

    if (taken) {
      return refuse("busy");
    }

    await closeOpenRuns({ actor, db, now, tx });

    // Ended until its page is written, so one that fails is never found open.
    const run = foundRow(
      await db
        .insert(tables.practiceRuns)
        .values({ channel: "chat", endedAt: now, ending: "dropped", id: runId, page: {} })
        .returning(),
    );

    await payForRun({ actor, db, now, onceMade: true, run, tx });
    const paid = await db.query.practiceRuns.findFirst({ where: { id: runId } });

    return {
      holdId: paid?.holdId ?? null,
      language: person?.language ?? company?.languages[0] ?? "en",
      userId: actor.userId,
    };
  },
});

const fillOwnSituation = defineOwnChange({
  input: z.strictObject({
    language: z.string(),
    page: practicePageSchema.nullable(),
    runId: uuidSchema(),
  }),
  name: "fillOwnSituation",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ db, tx }, { language, page, runId }) => {
    const run = await db.query.practiceRuns.findFirst({ where: { ending: "dropped", id: runId } });

    const isFilled =
      (await db.$count(tables.practiceLines, eq(tables.practiceLines.runId, runId))) > 0;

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

    if (run.holdId) {
      await payOnceMade(tx, run.holdId);
    }

    const scene = pickScene({ page, timesBefore: 0 });
    const { mood } = startMood({ ...scene, isHard: false });
    const filled: RunPage = { isHard: false, language, scene };

    await db
      .update(tables.practiceRuns)
      .set({ endedAt: null, ending: null, mood, page: filled })
      .where(eq(tables.practiceRuns.id, runId));

    await db
      .insert(tables.practiceLines)
      .values({ mood, position: 0, runId, side: "other", words: scene.opening });

    return { runId };
  },
});

function toFirstName(name: string): string {
  return name.split(/\s/u)[0] ?? name;
}

/**
 * Nobody at the company can tell it exists. `stop` says why there's none, such as a layoff, which is never
 * made up from a sentence.
 */
export async function startOwnSituation({
  company,
  ...sent
}: z.output<typeof ownSituationInput> & { company: string }): Promise<
  TeamsAnswer<{ runId: string; stop: PracticeStop | null }>
> {
  const { description, runId } = sent;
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
    isOwn: true,
    language,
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
