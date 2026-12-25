import { randomUUID } from "node:crypto";
import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { matching, tables } from "@zoonk/db";
import { z } from "zod";
import { get } from "../ask-teams";
import { innerOwn } from "../capabilities";
import { SAID_ID } from "../practice-world";
import { type TeamsWorld } from "../teams-world";
import { openRun } from "./practice-tries";
import { type Try } from "./try";

/** The first line of a chat Nina began, which a model is reading. */
async function sayMore(world: TeamsWorld) {
  const asked = { requestId: randomUUID(), ...(await openRun(world)) };

  const { claimedAt } = z
    .object({ claimedAt: z.date() })
    .parse(
      await get(world, {
        as: "nina",
        capability: innerOwn("claimPracticeLine"),
        sent: { ...asked, text: "Would Friday work?" },
      }),
    );

  return { ...asked, claimedAt };
}

export const TALK_TRIES: Partial<Record<string, Try>> = {
  keepGivenWords: {
    as: "nina",
    input: async ({ db, practice }) => {
      const runId = practice.phoneRunOf("nina");
      await db.delete(tables.practiceLines).where(matching.practiceLines({ position: 2, runId }));
      return { requestId: SAID_ID, runId, words: "By Saturday, please." };
    },
  },
  releasePracticeAnswer: {
    as: "nina",
    input: async (world) => {
      const runId = world.practice.runOf("nina");

      const { claimedAt } = z
        .object({ claimedAt: z.number() })
        .parse(
          await get(world, {
            as: "nina",
            capability: innerOwn("claimPracticeAnswer"),
            sent: { requestId: SAID_ID, runId },
          }),
        );

      return { claimedAt, runId };
    },
  },
  releasePracticeLine: { as: "nina", input: sayMore },
  savePracticeReview: {
    as: "nina",
    input: ({ practice }) => ({
      positions: [0, 1],
      review: { moment: 1, note: null, title: "You asked first", tryThis: "Offer a day." },
      runId: practice.runOf("nina"),
    }),
  },
  settlePracticeLine: {
    as: "nina",
    input: async (world) => {
      const { requestId, runId } = await sayMore(world);
      return { danger: null, heard: { ...NO_MARKS, asked: true }, requestId, runId };
    },
  },
};
