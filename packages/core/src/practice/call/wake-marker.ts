import "server-only";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { safeAsync } from "@zoonk/utils/error";
import { runOwn } from "../_utils/run-own";
import { readPracticeForModel } from "../see-run";

/**
 * While the phone rings, so the first line doesn't wait for it: the marker's first answer took 1.6 s longer than
 * its next ones in a real call (25 Dec 2026). What it says of this line is thrown away.
 */
export async function wakeMarker({
  company,
  runId,
}: {
  company: string;
  runId: string;
}): Promise<void> {
  const read = await runOwn({ capability: readPracticeForModel, company, sent: { runId } });

  if (read.status !== "ready") {
    return;
  }

  const { holdId, lines, page, userId } = read.data;

  await safeAsync(() =>
    markPracticeLine({
      analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
      before: lines.slice(0, 1),
      line: "…",
      scene: page.scene,
    }),
  );
}
