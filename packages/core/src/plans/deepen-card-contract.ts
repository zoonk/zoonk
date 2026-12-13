import { z } from "zod";

const titledRow = { title: z.string() };

const donorEvidenceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("priority") }),
  z.object({ correct: z.int().min(0), kind: z.literal("strength"), total: z.int().min(1) }),
]);

const donorSchema = z.object({
  area: z.string(),
  evidence: donorEvidenceSchema,
  lessons: z.int().min(1),
});

export const deepenCardSchema = z.object({
  donors: z.array(donorSchema),
  incoming: z.array(
    z.discriminatedUnion("kind", [
      z.object({ ...titledRow, kind: z.literal("redo") }),
      z.object({ ...titledRow, kind: z.literal("ready") }),
      z.object({ kind: z.literal("new"), title: z.null() }),
    ]),
  ),
  keptArea: z.string().nullable(),
  topic: z.string(),
});

export type DeepenCard = z.infer<typeof deepenCardSchema>;
