import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askApi } from "../follow-ups/ask-api";

export const outlineRunSchema = z.object({
  /** Null asks about `runId` itself, such as the goal's own run. */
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

  return z.boolean().parse(await askApi({ input, path: "outline-run" }));
}
