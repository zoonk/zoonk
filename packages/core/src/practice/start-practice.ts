import { isDeepStrictEqual } from "node:util";
import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { type PracticeRun, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { type TeamsActor } from "../teams/access/teams-actor";
import { notThere, refuse } from "../teams/access/teams-answer";
import { type InPractice, closeRun } from "./_utils/close-run";
import { findUnspoken } from "./_utils/find-unspoken";
import { keepSignIn } from "./_utils/keep-sign-in";
import { payForRun } from "./may-practice";
import { startMood } from "./mood";
import { countTimes, pickNextScene } from "./next-scene";
import { type RunLine, type RunPage, lockRun, runPageSchema } from "./practice-run";
import { pickScene } from "./scene";

type Copied = {
  fromId: string;
  lines: readonly RunLine[];
  mood: number;
  /** When one of somebody's own was first written: its page goes 30 days after that, in a copy too. */
  since?: Date;
};

/** Only one is open at a time, for each person: the one they left closes when another starts. */
export async function closeOpenRuns({
  actor: { organizationId },
  ...given
}: Omit<InPractice, "organizationId"> & { actor: TeamsActor }): Promise<void> {
  const left = await given.db.query.practiceRuns.findMany({ where: { endedAt: { isNull: true } } });

  /* oxlint-disable no-await-in-loop -- One write after another in the same transaction. */
  for (const { id } of left) {
    const open = await lockRun(given.db, id);
    await closeRun({ ...given, ending: "dropped", open, organizationId });
  }
  /* oxlint-enable no-await-in-loop */
}

export async function openRun({
  copied,
  data,
  toPage,
  actor,
  ...given
}: Omit<InPractice, "organizationId"> & {
  actor: TeamsActor;
  copied?: Copied;
  data: Pick<PracticeRun, "channel" | "situationId" | "workId">;
  /** Asked once no other press of theirs can open one, since who comes next depends on what they opened. */
  toPage: () => Promise<RunPage> | RunPage;
}): Promise<{ runId: string }> {
  const { db, tx } = given;
  await tx.execute(sql`SELECT 1 FROM users WHERE id = ${actor.userId}::uuid FOR NO KEY UPDATE`);
  const page = await toPage();

  const unspoken = await findUnspoken(
    { db, tx },
    { ...data, copiedFromId: copied?.fromId },
    copied?.lines.length,
  );

  const [kept, asked] = [unspoken?.page, page].map((one) => runPageSchema.safeParse(one).data);

  if (unspoken && isDeepStrictEqual(kept, asked)) {
    await keepSignIn({ actor, db }, unspoken.id);
    return { runId: unspoken.id };
  }

  const mood = copied?.mood ?? startMood({ ...page.scene, isHard: page.isHard }).mood;

  await closeOpenRuns({ ...given, actor });

  const run = foundRow(
    await db
      .insert(tables.practiceRuns)
      .values({
        ...data,
        copiedFromId: copied?.fromId ?? null,
        mood,
        page,
        signedInWith: actor.signedInWith,
        ...(copied?.since && { createdAt: copied.since }),
      })
      .returning(),
  );

  await payForRun({ ...given, actor, run });

  if (copied) {
    const rows = copied.lines.map(
      ({ createdAt, heard, mood: moodAfter, side, words }, position) => ({
        createdAt,
        mood: moodAfter,
        position,
        runId: run.id,
        side,
        words,
        ...(heard && { marks: heard }),
      }),
    );

    if (rows.length > 0) {
      await db.insert(tables.practiceLines).values(rows);
    }
  } else if (data.channel !== "colleague") {
    await db
      .insert(tables.practiceLines)
      .values({ mood, position: 0, runId: run.id, side: "other", words: page.scene.opening });
  }

  return { runId: run.id };
}

async function checkIsTheirs({
  db,
  situationId,
  workId,
}: {
  db: OwnDb;
  situationId: string;
  workId: string;
}): Promise<void> {
  const work = await db.query.teamsWorks.findFirst({ where: { id: workId } });

  const training = work?.trainingId
    ? await db.query.teamsTrainings.findFirst({ where: { id: work.trainingId } })
    : null;

  if (work?.situationId !== situationId && training?.situationId !== situationId) {
    notThere();
  }
}

export const startPractice = defineOwnChange({
  input: z.strictObject({
    channel: z.enum(["phone", "chat", "colleague"]),
    isHard: z.boolean(),
    side: z.enum(["answer", "play"]).default("answer"),
    situationId: uuidSchema(),
    workId: uuidSchema().nullable(),
  }),
  name: "startPractice",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ actor, db, now, tx }, { channel, isHard, side, situationId, workId }) => {
    const situation = await db.query.teamsSituations.findFirst({
      where: { id: situationId, state: "ready" },
    });

    if (!situation) {
      return notThere();
    }

    if (workId) {
      await checkIsTheirs({ db, situationId, workId });
    }

    if (channel === "phone" && !situation.channels.includes("phone")) {
      refuse("chatOnly");
    }

    const { language } = situation;
    const page = practicePageSchema.parse(situation.page);

    return openRun({
      actor,
      data: { channel, situationId, workId },
      db,
      now,
      toPage: async () => {
        const timesBefore = await countTimes({ db, tx }, { situationId });

        return {
          isHard,
          language,
          // Whoever joins gets this same scene, so together both keep the one name the page has.
          scene:
            channel === "colleague"
              ? pickScene({ page, timesBefore })
              : pickNextScene({ language, page, timesBefore }),
          ...(channel === "colleague" && { side }),
        };
      },
      tx,
    });
  },
});
