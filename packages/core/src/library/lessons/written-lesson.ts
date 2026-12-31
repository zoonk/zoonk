import { type GenerationStatus } from "@zoonk/db/enums";

/** A lesson is only a name, with a line on what it teaches, until the first person asks for it. */
export function isLessonWritten({ contentStatus }: { contentStatus: GenerationStatus }): boolean {
  return contentStatus === "completed";
}
