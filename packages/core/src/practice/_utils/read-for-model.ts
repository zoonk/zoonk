import "server-only";
import { readPracticeForModel } from "../see-run";
import { runOwn } from "./run-own";

/** What a model is shown of a practice, and whose use of AI it is. */
export async function readForModel({ company, runId }: { company: string; runId: string }) {
  const read = await runOwn({ capability: readPracticeForModel, company, sent: { runId } });

  if (read.status !== "ready") {
    return read;
  }

  const { holdId, lines, page, userId } = read.data;

  return {
    data: {
      analytics: {
        contentScope: "personal" as const,
        distinctId: userId,
        holdId: holdId ?? undefined,
      },
      lines,
      page,
    },
    status: "ready" as const,
  };
}
