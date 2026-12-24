import { PRACTICE_DANGERS, practiceMarksSchema } from "@zoonk/ai/tasks/practice/practice-marks";
import { practiceSceneSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type OwnDb } from "../teams/access/own-db";
import { notThere } from "../teams/access/teams-answer";
import { type HeardLine, type PracticeState, playMoods } from "./mood";

/** What a run keeps of its situation, so a page edited later changes nothing for whoever is in it. */
export const runPageSchema = z.object({
  isHard: z.boolean(),
  language: z.string(),
  scene: practiceSceneSchema,
  /** Of two colleagues, whether this one answers or plays the other person. */
  side: z.enum(["answer", "play"]).optional(),
  /** The situation somebody who writes it was trying. The run itself names none, so it's on nobody's list. */
  tryOf: uuidSchema().optional(),
});

export type RunPage = z.infer<typeof runPageSchema>;
export type PracticeSide = NonNullable<RunPage["side"]>;

type PracticeLine = TeamsRow<"PracticeLine">;
export type PracticeRun = TeamsRow<"PracticeRun">;

export const SILENCE = "silence";
export const heardSchema = z.union([z.literal(SILENCE), practiceMarksSchema]);

/** One line of a run, as any page may show it. */
export const shownLineSchema = z.object({
  isDropped: z.boolean(),
  position: z.int(),
  /** Sent again with this, a line that never got its answer gets it. */
  requestId: z.string().nullable(),
  side: z.enum(["person", "other"]),
  words: z.string(),
});

/** A lesson of theirs about something the practice showed they missed. */
export const lessonBehindSchema = z.object({
  givenId: uuidSchema(),
  lessonId: uuidSchema(),
  minutes: z.int(),
  title: z.string(),
});

export type LessonBehind = z.output<typeof lessonBehindSchema>;

const reviewSchema = z.object({
  /** Whether it says enough of them to call the course's other lessons known. */
  knowsTheRest: z.boolean().default(false),
  /** The ones about what they missed, from the course this belongs to. */
  lessons: z.array(lessonBehindSchema).default([]),
  /** The position of the person's line that turned it. */
  moment: z.int(),
  note: z.string().nullable(),
  title: z.string(),
  tryThis: z.string(),
});

export const runResultSchema = z.object({
  /** Whoever is having the other person's answer to a line written, and since when, so it's paid for once. */
  answering: z.object({ at: z.number(), requestId: uuidSchema() }).nullable().default(null),
  /** Whether it counts as practiced, however it went. */
  counts: z.boolean().default(false),
  danger: z.enum(PRACTICE_DANGERS).nullable().default(null),
  leaves: z.enum(["agreed", "fedUp", "outOfTime"]).nullable().default(null),
  /** The colleague on the other phone, and their own run. Forgotten when it ends. */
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
  const run = await db.practiceRun.findFirst({ where: { id: runId } });

  const page = runPageSchema.safeParse(run?.page);

  // One of their own has no page until it's written.
  if (!run || !page.success) {
    return notThere();
  }

  const lines = await db.practiceLine.findMany({
    orderBy: [{ position: "asc" }],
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
  const { count } = await db.practiceRun.updateMany({
    data: { updatedAt: new Date() },
    where: { id: runId },
  });

  return count === 0 ? notThere() : readRun(db, runId);
}

type Countable = Pick<RunLine, "heard" | "isDropped" | "side">;

/** The person's lines our rules count: marked, and really said. */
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
