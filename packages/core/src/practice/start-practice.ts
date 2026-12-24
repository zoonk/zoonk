import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { type TeamsActor } from "../teams/access/teams-actor";
import { notThere, refuse } from "../teams/access/teams-answer";
import { type InPractice, closeRun } from "./_utils/close-run";
import { payForRun } from "./may-practice";
import { startMood } from "./mood";
import { countTimes, pickNextScene } from "./next-scene";
import { type PracticeRun, type RunLine, type RunPage, lockRun } from "./practice-run";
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
  const left = await given.db.practiceRun.findMany({ where: { endedAt: null } });

  /* oxlint-disable no-await-in-loop -- One write after another in the same transaction. */
  for (const { id } of left) {
    const open = await lockRun(given.db, id);
    await closeRun({ ...given, ending: "dropped", open, organizationId });
  }
  /* oxlint-enable no-await-in-loop */
}

/**
 * Opens a run with the first thing the other person says, or with what was said until a moment. A colleague
 * says it out loud, and nothing is kept.
 */
export async function openRun({
  copied,
  data,
  page,
  actor,
  ...given
}: Omit<InPractice, "organizationId"> & {
  actor: TeamsActor;
  copied?: Copied;
  data: Pick<PracticeRun, "channel" | "situationId" | "workId">;
  page: RunPage;
}): Promise<{ runId: string }> {
  const { db } = given;
  const mood = copied?.mood ?? startMood({ ...page.scene, isHard: page.isHard }).mood;

  await closeOpenRuns({ ...given, actor });

  const run = await db.practiceRun.create({
    data: {
      ...data,
      copiedFromId: copied?.fromId ?? null,
      mood,
      page,
      ...(copied?.since && { createdAt: copied.since }),
    },
  });

  await payForRun({ ...given, actor, run });

  if (copied) {
    await db.practiceLine.createMany({
      data: copied.lines.map(({ createdAt, heard, mood: moodAfter, side, words }, position) => ({
        createdAt,
        mood: moodAfter,
        position,
        runId: run.id,
        side,
        words,
        ...(heard && { marks: heard }),
      })),
    });
  } else if (data.channel !== "colleague") {
    await db.practiceLine.create({
      data: { mood, position: 0, runId: run.id, side: "other", words: page.scene.opening },
    });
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
  const work = await db.teamsWork.findFirst({ where: { id: workId } });

  const training = work?.trainingId
    ? await db.teamsTraining.findFirst({ where: { id: work.trainingId } })
    : null;

  if (work?.situationId !== situationId && training?.situationId !== situationId) {
    notThere();
  }
}

/** A situation somebody was given, opens from a course or picked alone. Its secret is another each time. */
export const startPractice = defineOwnChange({
  input: z.strictObject({
    channel: z.enum(["phone", "chat", "colleague"]),
    isHard: z.boolean(),
    /** With a colleague: whether this one answers or plays the other person. */
    side: z.enum(["answer", "play"]).default("answer"),
    situationId: uuidSchema(),
    workId: uuidSchema().nullable(),
  }),
  name: "startPractice",
  output: z.object({ runId: uuidSchema() }),
  run: async ({ actor, db, now, tx }, { channel, isHard, side, situationId, workId }) => {
    const situation = await db.teamsSituation.findFirst({
      where: { id: situationId, state: "ready" },
    });

    if (!situation) {
      return notThere();
    }

    if (workId) {
      await checkIsTheirs({ db, situationId, workId });
    }

    // Chat is always possible: it's what's left of a situation by phone once calls are off.
    if (channel === "phone" && !situation.channels.includes("phone")) {
      refuse("chatOnly");
    }

    const timesBefore = await countTimes(db, situationId);
    const { language } = situation;
    const page = practicePageSchema.parse(situation.page);

    return openRun({
      actor,
      data: { channel, situationId, workId },
      db,
      now,
      page: {
        isHard,
        language,
        // Whoever joins gets this same scene, so together both keep the one name the page has.
        scene:
          channel === "colleague"
            ? pickScene({ page, timesBefore })
            : pickNextScene({ language, page, timesBefore }),
        ...(channel === "colleague" && { side }),
      },
      tx,
    });
  },
});
