import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { systemDb } from "../access/system-db";

const questionSchema = z.object({
  /** What was picked or typed. Null while nobody answered. */
  answer: z.string().nullable(),
  /** The person at the company who answered. */
  answeredById: uuidSchema().nullable(),
  choices: z.array(z.string()),
  id: uuidSchema(),
  /** The note that carries it to whoever was asked instead. */
  noteId: uuidSchema().nullable(),
  question: z.string(),
});

export type BriefQuestion = z.infer<typeof questionSchema>;

const briefSchema = z.object({
  /** The points about something else, by key, so they can be left out in one press. */
  aside: z.array(z.string()).default([]),
  /** The documents somebody picked. Nothing else of the company's is read for this course. */
  documentIds: z.array(uuidSchema()).default([]),
  questions: z.array(questionSchema).default([]),
  /** When every page of them was read for rules. Null while some wasn't, so nobody can say yes yet. */
  readAt: z.iso.datetime().nullable().default(null),
  /** What people should be able to do, as somebody typed it. */
  words: z.string().default(""),
});

export type Brief = z.output<typeof briefSchema>;

export function readBrief(brief: unknown): Brief {
  return briefSchema.parse(brief ?? {});
}

export function toBrief(brief: Partial<Brief>): Brief {
  return briefSchema.parse(brief);
}

/**
 * Changes one part of what a course was asked for, under its training's lock: an answer and the reading of its
 * documents can land together.
 */
export async function changeBrief(
  tx: TransactionClient,
  {
    change,
    organizationId,
    trainingId,
  }: { change: (brief: Brief) => Partial<Brief>; organizationId: string; trainingId: string },
): Promise<Brief> {
  await tx.$queryRaw`
    SELECT 1 FROM teams_trainings
    WHERE id = ${trainingId}::uuid AND organization_id = ${organizationId}::uuid FOR NO KEY UPDATE`;

  const db = systemDb(tx, organizationId);
  const training = await db.teamsTraining.findFirstOrThrow({ where: { id: trainingId } });
  const brief = readBrief(training.brief);
  const changed = briefSchema.parse({ ...brief, ...change(brief) });

  await db.teamsTraining.updateMany({ data: { brief: changed }, where: { id: trainingId } });
  return changed;
}
