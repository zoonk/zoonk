import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { type WithReason } from "../reason/reason-provider";
import { checkAnswerAction, checkWorkAction } from "./work-actions";

export type CheckItem = ToCheck["items"][number];

/** What a teacher makes of one: how much of each point is there, and their words. */
export type Draft = { points: DecidedPoint[]; words: string };

export function getItemKey({ answer, workId }: CheckItem): string {
  return answer?.id ?? workId;
}

export function startDraft(item: CheckItem | undefined): Draft {
  return item?.writing
    ? { points: item.writing.points, words: item.writing.note }
    : { points: [], words: item?.reply ?? "" };
}

/** Null takes back what was said of it. */
export async function saveChecked(
  { answer, workId }: CheckItem,
  { said, withReason }: { said: (Draft & { again: boolean }) | null; withReason: WithReason },
): Promise<boolean> {
  if (answer) {
    const verdict = said?.again ? "wrong" : "right";

    const { status } = await withReason((why) =>
      checkAnswerAction({
        answerId: answer.id,
        verdict: said ? verdict : "waiting",
        why,
        words: said?.words ?? "",
        workId,
      }),
    );

    return status === "ready";
  }

  const result = said?.again ? "again" : "done";

  return checkWorkAction({
    ...(said && said.points.length > 0 && { points: said.points }),
    result: said ? result : "unchecked",
    words: said?.words ?? "",
    workId,
  });
}
