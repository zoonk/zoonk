import "server-only";
import { type TeamsOwnPart } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { showStepOptions } from "../../lesson-player/_utils/shown-step-options";
import { lessonStepAnswerSchema } from "../../lesson-player/contract";
import { isAnswerableStep } from "../../lesson-player/lesson-run";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { defineOwnChange, defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { notThere } from "../access/teams-answer";
import { answerScreen } from "./_utils/answer-screen";
import { getGivenSeed, loadLessonAt, loadScreen } from "./_utils/given-content";
import { type MissedQuestion, findMissed } from "./_utils/missed-questions";
import { toSavedAnswer } from "./_utils/own-answers";
import { holdPart } from "./_utils/own-part";
import { answerOutcomeSchema } from "./play-lesson";

/** What they missed longer ago is gone from Today, and still in its lesson. */
const REMEMBERED_DAYS = 45;

export async function readTimeZone(db: OwnDb): Promise<string> {
  const [person, company] = await Promise.all([
    db.teamsPerson.findFirst(),
    db.teamsCompany.findFirst(),
  ]);

  return person?.timeZone ?? company?.timeZone ?? "UTC";
}

/** Their missed questions that come back today, from every course here. */
export async function readReturns(
  db: OwnDb,
  { now, timeZone }: { now: Date; timeZone: string },
): Promise<ReturnType<typeof findMissed>> {
  const answers = await db.teamsOwnAnswer.findMany({
    orderBy: [{ createdAt: "asc" }],
    where: { createdAt: { gte: new Date(now.getTime() - REMEMBERED_DAYS * MS_PER_DAY) } },
  });

  return findMissed(answers, { now, timeZone });
}

/** The same screen again, laid out in another order than the lesson had. */
function toSeed({ id, lessonId, userId }: TeamsOwnPart): string {
  return getGivenSeed({ givenId: id, lessonId, round: 0, userId });
}

async function loadQuestion(
  parts: readonly TeamsOwnPart[],
  { partId, stepId }: MissedQuestion,
): Promise<{ partId: string; step: PlayableLibraryStep } | null> {
  const part = parts.find(({ id }) => id === partId);

  const lesson =
    part && (await loadLessonAt({ lessonId: part.lessonId, version: part.lessonVersion }));

  const step = lesson?.steps.find((item) => item.id === stepId && isAnswerableStep(item));

  return part && lesson && step
    ? { partId, step: showStepOptions({ lesson, seed: toSeed(part), step }) }
    : null;
}

/** Nobody else ever learns which. */
export const seeReturns = defineOwnRead({
  input: z.strictObject({}),
  name: "seeReturns",
  output: z.object({
    language: z.string(),
    learnerId: uuidSchema(),
    questions: z.array(z.object({ partId: uuidSchema(), step: z.custom<PlayableLibraryStep>() })),
  }),
  run: async ({ actor, db, now }) => {
    const { due } = await readReturns(db, { now, timeZone: await readTimeZone(db) });

    const parts = await db.teamsOwnPart.findMany({
      where: { id: { in: due.map(({ partId }) => partId) } },
    });

    const loaded = await Promise.all(due.map((missed) => loadQuestion(parts, missed)));

    return {
      language: parts[0]?.language ?? "",
      learnerId: actor.userId,
      questions: loaded.filter((question) => question !== null),
    };
  },
});

export const answerReturn = defineOwnChange({
  input: z.strictObject({
    answer: lessonStepAnswerSchema,
    attemptId: uuidSchema(),
    partId: uuidSchema(),
    stepId: uuidSchema(),
  }),
  load: async ({ stepId }) => {
    const receivedAt = new Date();
    return { receivedAt, screen: await loadScreen(stepId) };
  },
  name: "answerReturn",
  output: z.object({ outcome: answerOutcomeSchema }),
  run: async (
    { db, loaded: { receivedAt, screen }, tx },
    { answer, attemptId, partId, stepId },
  ) => {
    const held = await holdPart(tx, { db, partId });

    if (
      !held ||
      screen?.row.lessonId !== held.part.lessonId ||
      screen.row.version !== held.part.lessonVersion
    ) {
      return notThere();
    }

    const { part } = held;

    const { keep, outcome } = await answerScreen({
      answers: await db.teamsOwnAnswer.findMany({ where: { id: attemptId, partId } }),
      isDone: false,
      receivedAt,
      screen,
      seed: toSeed(part),
      sent: { answer, attemptId },
      startedAt: part.createdAt,
    });

    if (keep) {
      await db.teamsOwnAnswer.createMany({
        data: [
          {
            ...toSavedAnswer(keep),
            createdAt: receivedAt,
            id: attemptId,
            isReturn: true,
            partId,
            stepId,
            try: part.tries + 1,
          },
        ],
        skipDuplicates: true,
      });
    }

    return { outcome };
  },
});
