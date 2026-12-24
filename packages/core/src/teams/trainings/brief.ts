import { type TransactionClient } from "@zoonk/db";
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

const askSchema = z.object({ by: z.string(), since: z.iso.datetime() });

const briefSchema = z.object({
  aside: z.array(z.string()).default([]),
  /** Nothing else of the company's is read for this course. */
  documentIds: z.array(uuidSchema()).default([]),
  freeLessons: z.int().default(0),
  /** The last ask a run works on, by the course it's for: each of its languages has one. `openWork` sets it. */
  going: z.record(z.string(), askSchema).default({}),
  questions: z.array(questionSchema).default([]),
  /** When they were read for rules. Null for one whose document changed since, too. */
  readAt: z.iso.datetime().nullable().default(null),
  untold: z.record(z.string(), z.array(z.string())).default({}),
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

/** One that takes longer died with its run, and what it left can be asked for again. */
const LONGEST_WORK_HOURS = 3;

/**
 * Somebody is reading, writing or checking it: nobody knows yet what it leaves out, and what isn't written
 * is on its way.
 */
export function isGoing({ going }: Brief, work: string): boolean {
  const since = going[work]?.since;

  return since !== undefined && Date.now() - Date.parse(since) < LONGEST_WORK_HOURS * MS_PER_HOUR;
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

  await systemDb(tx, organizationId).teamsTraining.updateMany({
    data: { brief: changed },
    where: { id: trainingId },
  });

  return changed;
}
