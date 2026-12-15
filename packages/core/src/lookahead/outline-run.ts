import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readRunProgress } from "../follow-ups/read-run-progress";

export const outlineRunSchema = z.object({
  courseId: uuidSchema().nullable(),
  goalId: uuidSchema(),
  lessonsAskedAt: z.number().nullable(),
  runId: z.string().nullable(),
});

export type OutlineRun = z.infer<typeof outlineRunSchema>;

type Reader = (input: OutlineRun) => Promise<boolean>;

declare global {
  var zoonkOutlineRunReader: Reader | undefined;
}

export function registerOutlineRunReader(reader: Reader): void {
  globalThis.zoonkOutlineRunReader = reader;
}

export async function readOutlineRun(input: OutlineRun): Promise<boolean> {
  if (globalThis.zoonkOutlineRunReader) {
    return globalThis.zoonkOutlineRunReader(input);
  }

  return z.boolean().parse(await readRunProgress("outline-run", input));
}
