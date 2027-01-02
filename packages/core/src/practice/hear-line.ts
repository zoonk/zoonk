import "server-only";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { safeAsync } from "@zoonk/utils/error";
import { type z } from "zod";
import { type TeamsAnswer } from "../teams/access/teams-answer";
import { runOwn } from "./_utils/run-own";
import { whenFree } from "./_utils/when-free";
import { claimPracticeLine, releasePracticeLine } from "./claim-line";
import { SILENCE } from "./practice-run";
import { type PracticeForModel } from "./see-run";
import { settlePracticeLine } from "./settle-line";

export type HeardPractice = z.output<typeof settlePracticeLine.output>;
type SentLine = z.input<typeof claimPracticeLine.input> & { company: string };
export type ClaimedLine = z.output<typeof claimPracticeLine.output>;

export function claimLine({ company, ...sent }: SentLine): Promise<TeamsAnswer<ClaimedLine>> {
  return whenFree(() => runOwn({ capability: claimPracticeLine, company, sent }));
}

export function findLine(
  { lines }: Pick<PracticeForModel, "lines">,
  requestId: string,
): { before: PracticeForModel["lines"]; words: string } {
  const index = lines.findIndex((line) => line.requestId === requestId);
  const before = lines.slice(0, Math.max(0, index)).filter(({ isDropped }) => !isDropped);
  return { before, words: lines[index]?.words ?? "" };
}

async function markLine(practice: PracticeForModel, requestId: string) {
  const { before, words } = findLine(practice, requestId);

  if (words === "") {
    return { danger: null, heard: SILENCE } as const;
  }

  const { holdId, page, userId } = practice;

  const { data } = await markPracticeLine({
    analytics: { contentScope: "personal", distinctId: userId, holdId: holdId ?? undefined },
    before,
    line: words,
    scene: page.scene,
  });

  return { danger: data.danger, heard: data.marks };
}

/** Whoever claimed a line has it marked and weighed. */
export async function hearClaimed({
  claimed: { claimedAt, needsMarks, practice },
  company,
  requestId,
  runId,
}: {
  claimed: ClaimedLine;
  company: string;
  requestId: string;
  runId: string;
}): Promise<TeamsAnswer<HeardPractice>> {
  const marked = needsMarks
    ? await markLine(practice, requestId).catch(async (error: unknown) => {
        await safeAsync(() =>
          runOwn({
            capability: releasePracticeLine,
            company,
            sent: { claimedAt, requestId, runId },
          }),
        );

        throw error;
      })
    : { danger: null, heard: null };

  return runOwn({ capability: settlePracticeLine, company, sent: { ...marked, requestId, runId } });
}

/**
 * A small model says what the line did; our rules move the mood and decide whether the other person leaves. A
 * line sent again gets the same answer, and waits for it while the first try goes on.
 */
export async function hearLine(sent: Omit<SentLine, "call">): Promise<TeamsAnswer<HeardPractice>> {
  const { company, requestId, runId } = sent;
  const claimed = await claimLine(sent);

  return claimed.status === "ready"
    ? hearClaimed({ claimed: claimed.data, company, requestId, runId })
    : claimed;
}
