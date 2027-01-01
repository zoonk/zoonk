import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** What `AdminTargetPicker` sends a search: the record being moved and what staff typed. */
export const targetSearchSchema = z.object({
  query: z
    .string()
    .transform((query) => query.trim().slice(0, 100))
    .pipe(z.string().min(2)),
  recordId: uuidSchema(),
});

export type TargetSearchInput = { query: string; recordId: string };
