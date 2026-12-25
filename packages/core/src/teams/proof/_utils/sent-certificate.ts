import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_TEXT = 200;
const textSchema = z.string().trim().min(1).max(MAX_TEXT);

export const saidSchema = z.strictObject({
  doneOn: z.iso.date(),
  givenBy: textSchema.nullable(),
  title: textSchema,
  validUntil: z.iso.date().nullable(),
});

/** In the column that also holds a list. It counts for nothing until somebody says yes. */
export const sentSchema = z.object({
  file: z.string(),
  kind: z.literal("certificate"),
  personId: uuidSchema(),
  said: saidSchema,
});

export type Sent = z.output<typeof sentSchema>;

/** Sent, and nobody said yes or no. */
export const WAITING_CERTIFICATE = {
  appliedAt: null,
  kind: "proofs" as const,
  rows: { equals: "certificate", path: ["kind"] },
  undoneAt: null,
};
