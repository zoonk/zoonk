import { type TransactionClient } from "@zoonk/db";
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

const briefSchema = z.object({
  aside: z.array(z.string()).default([]),
  /** Nothing else of the company's is read for this course. */
  documentIds: z.array(uuidSchema()).default([]),
  freeLessons: z.int().default(0),
  /** Its rules were read and nobody looked for them in its lessons yet, so none is said to be missing. */
  isChecking: z.boolean().default(false),
  questions: z.array(questionSchema).default([]),
  /** When every page of them was read for rules. Null while some wasn't, so nobody can say yes yet. */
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
