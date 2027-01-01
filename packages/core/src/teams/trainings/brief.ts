import { type TransactionClient, eq, tables } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { systemDb } from "../access/system-db";
import { lockTraining } from "./lock-training";

const questionSchema = z.object({
  answer: z.string().nullable(),
  answeredById: uuidSchema().nullable(),
  choices: z.array(z.string()),
  id: uuidSchema(),
  noteId: uuidSchema().nullable(),
  question: z.string(),
});

export type BriefQuestion = z.infer<typeof questionSchema>;

const askSchema = z.object({
  by: z.string(),
  /** The rules it writes in, when it was asked for some. */
  pointIds: z.array(uuidSchema()).default([]),
  since: z.iso.datetime(),
  work: z.string(),
});

/** One of its languages that stopped where the bill had no room for the rest of its lessons. */
const waitSchema = z.object({
  courseId: uuidSchema(),
  holdId: uuidSchema().nullable(),
  requestId: uuidSchema(),
});

const briefSchema = z.object({
  /**
   * As of when a lesson says what it says, where its screens' own dates don't tell. One of the first language was
   * corrected by hand, or published by a yes. For a test, and in another language, it's when whoever wrote it began to
   * read the lessons it's from.
   */
  asOf: z.record(z.string(), z.iso.datetime()).default({}),
  aside: z.array(z.string()).default([]),
  /** Of a law's course of ours: when each language was last asked for, with each of its tries that day. */
  asked: z.array(z.object({ at: z.iso.datetime(), courseId: uuidSchema() })).default([]),
  /** When somebody said to write its lessons. Null while they're only named, which is on us. */
  askedToWrite: z.iso.datetime().nullable().default(null),
  /** Nothing else of the company's is read for this course. */
  documentIds: z.array(uuidSchema()).default([]),
  freeLessons: z.int().default(0),
  /** Every ask a run works on. `work` is the course it's for, one for each language, `TEST_WORK` or `GIVE_WORK`. */
  going: z.array(askSchema).default([]),
  /** Each time we were asked to name its lessons. None for a course we never named, such as one written by hand. */
  namings: z.array(z.iso.datetime()).default([]),
  /** Since when its documents wait to be read for rules, and its lessons to be looked at against them. */
  owed: z
    .object({ check: z.iso.datetime().nullable(), reading: z.iso.datetime().nullable() })
    .default({ check: null, reading: null }),
  questions: z.array(questionSchema).default([]),
  /** Of a law's course of ours: when one of its languages last came or failed, so nobody waits for that one anymore. */
  settledAt: z.iso.datetime().nullable().default(null),
  /** The rules each lesson of another language lost on the way, by their keys. */
  untold: z.record(z.string(), z.array(z.string())).default({}),
  /** The hourly bills run goes on with them once there's room. */
  waits: z.array(waitSchema).default([]),
  words: z.string().default(""),
});

export type Brief = z.output<typeof briefSchema>;

export function readBrief(brief: unknown): Brief {
  return briefSchema.parse(brief ?? {});
}

export function toBrief(brief: Partial<Brief>): Brief {
  return briefSchema.parse(brief);
}

/** A test is written beside its course, which can be given meanwhile. */
export const TEST_WORK = "test";

/** A law's course of ours, on its way to whoever waited for it. */
export const GIVE_WORK = "give";

/** One that takes longer died with its run, and what it left can be asked for again. */
const LONGEST_WORK_HOURS = 3;

export function isAlive({ since }: Brief["going"][number]): boolean {
  return Date.parse(since) > Date.now() - LONGEST_WORK_HOURS * MS_PER_HOUR;
}

/** The asks a run works on now, for a course, for one of its languages, or for `TEST_WORK`. */
export function listGoing({ going }: Brief, work: string): Brief["going"] {
  return going.filter((ask) => ask.work === work && isAlive(ask));
}

/** Somebody is reading, writing or checking it, so what isn't there is on its way. */
export function isGoing(brief: Brief, work: string): boolean {
  return listGoing(brief, work).length > 0;
}

/** Its lessons are ours to write, and nobody said to yet. */
export function isNamedOnly({ askedToWrite, namings }: Brief): boolean {
  return askedToWrite === null && namings.length > 0;
}

/** Nobody knows what it leaves out: somebody works on it, or its rules or its lessons changed since anybody looked. */
export function isUnchecked(brief: Brief, courseId: string): boolean {
  return isGoing(brief, courseId) || brief.owed.check !== null || brief.owed.reading !== null;
}

/** A look settles what it was owed for before it began. What changed meanwhile is owed another. */
export function settleOwed(since: string | null, startedAt: string): string | null {
  return since !== null && since > startedAt ? since : null;
}

/** These lessons say what they say as of `at`. */
export function dateLessons(
  { asOf }: Pick<Brief, "asOf">,
  { at, lessonIds }: { at: Date; lessonIds: readonly string[] },
): Brief["asOf"] {
  return { ...asOf, ...Object.fromEntries(lessonIds.map((id) => [id, at.toISOString()])) };
}

/** Somebody who speaks it corrected these lessons or said yes to them, so what we thought they lost is theirs to say. */
export function forgetLost(
  { untold }: Pick<Brief, "untold">,
  lessonIds: readonly string[],
): Brief["untold"] {
  return Object.fromEntries(Object.entries(untold).filter(([id]) => !lessonIds.includes(id)));
}

/** Under its training's lock: an answer and the reading of its documents can land together. */
export async function changeBrief(
  tx: TransactionClient,
  {
    change,
    organizationId,
    trainingId,
  }: { change: (brief: Brief) => Partial<Brief>; organizationId: string; trainingId: string },
): Promise<Brief> {
  const training = await lockTraining(tx, { organizationId, trainingId });

  if (!training) {
    throw new Error("The training this was asked for is gone.");
  }

  const brief = readBrief(training.brief);
  const changed = briefSchema.parse({ ...brief, ...change(brief) });

  await systemDb(tx, organizationId)
    .update(tables.teamsTrainings)
    .set({ brief: changed })
    .where(eq(tables.teamsTrainings.id, trainingId));

  return changed;
}
