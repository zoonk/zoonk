import "server-only";
import { runWithAiOpen } from "@zoonk/ai/ai-lock";

/**
 * Asks a model about a class, a lesson or a teacher's own file: work that holds nothing about any student.
 * Whoever calls it checked that this person may change plans there and that their school lets them ask.
 */
export function askAboutContent<Result>({
  ask,
  schoolId,
}: {
  ask: () => Promise<Result>;
  schoolId: string;
}): Promise<Result> {
  return runWithAiOpen({ allows: "content", schoolId }, ask);
}
