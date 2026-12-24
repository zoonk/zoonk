import "server-only";
import { reviewPractice } from "@zoonk/ai/tasks/practice/review-practice";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { type TeamsAnswer, refuse } from "../teams/access/teams-answer";
import { runOwn } from "./_utils/run-own";
import { listLessonsBehind } from "./lesson-behind";
import { findTurningLines } from "./mood";
import {
  countedLines,
  lessonBehindSchema,
  lockRun,
  playRun,
  runPageSchema,
  runResultSchema,
} from "./practice-run";
import { readEnd } from "./see-practice";

type Review = z.output<typeof runResultSchema>["review"];

const askSchema = z.object({
  ending: z.enum(["agreed", "fedUp", "outOfTime", "personLeft"]),
  goalsDone: z.array(z.boolean()),
  holdId: z.string().nullable(),
  lessons: z.array(lessonBehindSchema),
  /** Which lines were there, so a review of other lines is never kept. */
  lines: z.array(
    z.object({ position: z.int(), side: z.enum(["person", "other"]), words: z.string() }),
  ),
  moments: z.array(z.int()),
  page: runPageSchema,
  userId: z.string(),
});

/** Takes the review of an ended practice, so it's written once however many pages ask. For `reviewRun` alone. */
export const claimPracticeReview = defineOwnChange({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "claimPracticeReview",
  output: z.object({ ask: askSchema.nullable(), review: runResultSchema.shape.review.unwrap() }),
  run: async ({ actor, db, now, tx }, { runId }) => {
    const open = await lockRun(db, runId);
    const { page, result, run } = open;
    const end = readEnd(open);

    if (!end) {
      return refuse("notEnded");
    }

    const counted = countedLines(open.lines);
    const isOver = end.how === "danger" || end.how === "dropped" || run.channel === "colleague";

    if (result.review || isOver || counted.length === 0) {
      return { ask: null, review: result.review };
    }

    if (result.reviewClaimedAt && now.getTime() - result.reviewClaimedAt < MS_PER_MINUTE) {
      return refuse("busy");
    }

    await db.practiceRun.updateMany({
      data: { result: runResultSchema.parse({ ...result, reviewClaimedAt: now.getTime() }) },
      where: { id: runId },
    });

    const lines = open.lines.filter(({ isDropped }) => !isDropped);
    const positions = lines.map(({ position }) => position);

    const moments = findTurningLines(playRun(open)).flatMap((index) => {
      const position = counted[index]?.position;
      return position === undefined ? [] : [positions.indexOf(position)];
    });

    return {
      ask: {
        ending: z.enum(askSchema.shape.ending.options).parse(end.how),
        goalsDone: end.goals.map(({ isDone }) => isDone),
        holdId: run.holdId,
        lessons: await listLessonsBehind(
          { client: tx, db, organizationId: actor.organizationId },
          run,
        ),
        lines,
        moments,
        page,
        userId: actor.userId,
      },
      review: null,
    };
  },
});

/** Keeps the review, unless a line was dropped while it was written. For `reviewRun` alone. */
export const savePracticeReview = defineOwnChange({
  input: z.strictObject({
    positions: z.array(z.int()),
    review: runResultSchema.shape.review.unwrap().unwrap(),
    runId: uuidSchema(),
  }),
  name: "savePracticeReview",
  output: z.object({ review: runResultSchema.shape.review.unwrap() }),
  run: async ({ db }, { positions, review, runId }) => {
    const { lines, result } = await lockRun(db, runId);
    const now = lines.filter(({ isDropped }) => !isDropped).map(({ position }) => position);

    if (now.join(",") !== positions.join(",")) {
      return { review: null };
    }

    await db.practiceRun.updateMany({
      data: { result: runResultSchema.parse({ ...result, review }) },
      where: { id: runId },
    });

    return { review };
  },
});

/** The moment it turned and one thing to try, written once, right after a practice ends. */
export async function reviewRun({
  company,
  runId,
}: {
  company: string;
  runId: string;
}): Promise<TeamsAnswer<{ review: Review }>> {
  const claimed = await runOwn({ capability: claimPracticeReview, company, sent: { runId } });

  if (claimed.status !== "ready" || !claimed.data.ask) {
    return claimed;
  }

  const { ending, goalsDone, holdId, lessons, lines, moments, page, userId } = claimed.data.ask;
  const [first, ...others] = moments;

  if (first === undefined) {
    return { data: { review: null }, status: "ready" };
  }

  const { data } = await reviewPractice({
    analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
    ending,
    goalsDone,
    language: page.language,
    lessons: lessons.map(({ title }) => title),
    moments: [first, ...others],
    said: lines,
    scene: page.scene,
  });

  const missed = data.lessons.flatMap((index) => lessons[index] ?? []);
  const didItAll = ending === "agreed" && goalsDone.every(Boolean);

  return runOwn({
    capability: savePracticeReview,
    company,
    sent: {
      positions: lines.map(({ position }) => position),
      review: {
        // Something went wrong and no lesson is about it: nothing says what they know.
        knowsTheRest: missed.length > 0 || didItAll,
        lessons: missed,
        moment: lines[data.moment]?.position ?? 0,
        note: data.note,
        title: data.title,
        tryThis: data.tryThis,
      },
      runId,
    },
  });
}
