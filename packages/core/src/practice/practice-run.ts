import { PRACTICE_DANGERS, practiceMarksSchema } from "@zoonk/ai/tasks/practice/practice-marks";
import { practiceSceneSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { eq, tables } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type OwnDb } from "../teams/access/own-db";
import { notThere } from "../teams/access/teams-answer";
import { type HeardLine, type PracticeState, playMoods } from "./mood";

/** A copy, so a page edited later changes nothing for whoever is in it. */
export const runPageSchema = z.object({
  isHard: z.boolean(),
  language: z.string(),
  scene: practiceSceneSchema,
  side: z.enum(["answer", "play"]).optional(),
  /** The run itself names no situation, so it's on nobody's list. */
  tryOf: uuidSchema().optional(),
});

export type RunPage = z.infer<typeof runPageSchema>;
export type PracticeSide = NonNullable<RunPage["side"]>;

type PracticeLine = TeamsRow<"PracticeLine">;
export type PracticeRun = TeamsRow<"PracticeRun">;

export const SILENCE = "silence";
export const heardSchema = z.union([z.literal(SILENCE), practiceMarksSchema]);

export const shownLineSchema = z.object({
  isDropped: z.boolean(),
  position: z.int(),
  /** Sent again with this, a line that never got its answer gets it. */
  requestId: z.string().nullable(),
  side: z.enum(["person", "other"]),
  words: z.string(),
});

export const lessonBehindSchema = z.object({
  givenId: uuidSchema(),
  lessonId: uuidSchema(),
  minutes: z.int(),
  title: z.string(),
});

export type LessonBehind = z.output<typeof lessonBehindSchema>;

const reviewSchema = z.object({
  knowsTheRest: z.boolean().default(false),
  lessons: z.array(lessonBehindSchema).default([]),
  moment: z.int(),
  note: z.string().nullable(),
  title: z.string(),
  tryThis: z.string(),
});

export const runResultSchema = z.object({
  /** Who is having the other person's answer written, and since when, so it's paid for once. */
  answering: z.object({ at: z.number(), requestId: uuidSchema() }).nullable().default(null),
  counts: z.boolean().default(false),
  danger: z.enum(PRACTICE_DANGERS).nullable().default(null),
  leaves: z.enum(["agreed", "fedUp", "outOfTime"]).nullable().default(null),
  partner: z.object({ name: z.string(), runId: uuidSchema() }).nullable().default(null),
  review: reviewSchema.nullable().default(null),
  /** Whoever claimed the review and when, so two pages open at once pay for one. */
  reviewClaimedAt: z.number().nullable().default(null),
});

export type RunResult = z.infer<typeof runResultSchema>;
export type RunLine = Omit<PracticeLine, "marks"> & { heard: HeardLine | null };

export type OpenRun = { lines: RunLine[]; page: RunPage; result: RunResult; run: PracticeRun };

function toLine({ marks, ...line }: PracticeLine): RunLine {
  return { ...line, heard: marks === null ? null : heardSchema.parse(marks) };
}

export async function readRun(db: OwnDb, runId: string): Promise<OpenRun> {
  const run = await db.query.practiceRuns.findFirst({ where: { id: runId } });

  const page = runPageSchema.safeParse(run?.page);

  if (!run || !page.success) {
    return notThere();
  }

  const lines = await db.query.practiceLines.findMany({
    orderBy: { position: "asc" },
    where: { runId },
  });

  return {
    lines: lines.map((line) => toLine(line)),
    page: page.data,
    result: runResultSchema.parse(run.result ?? {}),
    run,
  };
}

/** Everything that changes a run takes its row first, so two devices are heard one after the other. */
export async function lockRun(db: OwnDb, runId: string): Promise<OpenRun> {
  const count =
    (
      await db
        .update(tables.practiceRuns)
        .set({ updatedAt: new Date() })
        .where(eq(tables.practiceRuns.id, runId))
    ).rowCount ?? 0;

  return count === 0 ? notThere() : readRun(db, runId);
}

type Countable = Pick<RunLine, "heard" | "isDropped" | "side">;

export function countedLines<Line extends Countable>(
  lines: readonly Line[],
): (Line & { heard: HeardLine })[] {
  return lines.filter(
    (line): line is Line & { heard: HeardLine } =>
      line.side === "person" && !line.isDropped && line.heard !== null,
  );
}

export function playRun({
  lines,
  page,
}: {
  lines: readonly Countable[];
  page: RunPage;
}): PracticeState[] {
  return playMoods({
    lines: countedLines(lines).map(({ heard }) => heard),
    start: { ...page.scene, isHard: page.isHard },
  });
}

export function lastState(states: readonly PracticeState[]): PracticeState {
  const last = states.at(-1);

  if (!last) {
    throw new Error("A practice always has the mood it starts in");
  }

  return last;
}
