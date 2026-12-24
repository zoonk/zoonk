import "server-only";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { safeAsync } from "@zoonk/utils/error";
import { type z } from "zod";
import { type TeamsAnswer } from "../teams/access/teams-answer";
import { runOwn } from "./_utils/run-own";
import { whenFree } from "./_utils/when-free";
import { claimPracticeLine, type practiceLineInput, releasePracticeLine } from "./claim-line";
import { SILENCE } from "./practice-run";
import { readPracticeForModel } from "./see-run";
import { settlePracticeLine } from "./settle-line";

export type HeardPractice = z.output<typeof settlePracticeLine.output>;
type SentLine = z.input<typeof practiceLineInput> & { company: string };

async function markLine({ company, requestId, runId }: SentLine) {
  const read = await runOwn({ capability: readPracticeForModel, company, sent: { runId } });

  if (read.status !== "ready") {
    return read;
  }

  const { holdId, lines, page, userId } = read.data;
  const index = lines.findIndex((line) => line.requestId === requestId);
  const words = lines[index]?.words ?? "";

  if (words === "") {
    return { data: { danger: null, heard: SILENCE }, status: "ready" } as const;
  }

  const { data } = await markPracticeLine({
    analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
    before: lines.slice(0, index).filter(({ isDropped }) => !isDropped),
    line: words,
    scene: page.scene,
  });

  return { data: { danger: data.danger, heard: data.marks }, status: "ready" } as const;
}

/**
 * Hears one line of a practice, by chat or by voice: saves it once, has a small model say what it did, and lets
 * our rules move the mood and decide whether the other person leaves. A line sent again gets the same answer, and
 * waits for it while the first try goes on.
 */
export async function hearLine(sent: SentLine): Promise<TeamsAnswer<HeardPractice>> {
  const { company, goesOn, requestId, runId, text } = sent;

  const claimed = await whenFree(() =>
    runOwn({ capability: claimPracticeLine, company, sent: { goesOn, requestId, runId, text } }),
  );

  if (claimed.status !== "ready") {
    return claimed;
  }

  const { claimedAt, needsMarks } = claimed.data;

  const marked = needsMarks
    ? await markLine(sent).catch(async (error: unknown) => {
        await safeAsync(() =>
          runOwn({
            capability: releasePracticeLine,
            company,
            sent: { claimedAt, requestId, runId },
          }),
        );

        throw error;
      })
    : ({ data: { danger: null, heard: null }, status: "ready" } as const);

  if (marked.status !== "ready") {
    return marked;
  }

  return runOwn({
    capability: settlePracticeLine,
    company,
    sent: { ...marked.data, requestId, runId },
  });
}
