import { toDayBlockRef } from "@zoonk/core/sessions/day-block";
import { type SetStudyBlockSkippedInput } from "@zoonk/core/sessions/set-study-block-skipped-contract";
import { type DayStep } from "@zoonk/learn/session/session-types";

/** `sessionId` is the started day the block belongs to, where the page knows it. */
export type StudyBlockSkip = Pick<SetStudyBlockSkippedInput, "skipRevision" | "target"> &
  Pick<DayStep, "kind" | "skip"> & { sessionId?: string };

export function toStudyBlockSkip(
  block: DayStep | (Pick<DayStep, "kind" | "skip" | "skipRevision"> & { id: string }),
  {
    goalId,
    localDate,
    sessionId,
  }: { goalId: string; localDate: Date | string; sessionId?: string },
): StudyBlockSkip {
  const shownDate =
    typeof localDate === "string" ? localDate : localDate.toISOString().slice(0, 10);

  return {
    kind: block.kind,
    sessionId,
    skip: block.skip,
    skipRevision: block.skipRevision,
    target:
      "id" in block
        ? { blockId: block.id, goalId, kind: "block", shownDate }
        : { goalId, kind: "ref", ref: toDayBlockRef(block), shownDate },
  };
}
