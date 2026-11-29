import { type Goal, type StudySession, type StudySessionBlock } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type BlockPayload } from "../block-payload";

export function getBlockSkip({
  answered,
  block,
  dayOpen,
  goalKind,
  payload,
  writingSent,
}: {
  answered: boolean;
  block: Pick<StudySessionBlock, "kind" | "status">;
  dayOpen: boolean;
  goalKind?: Goal["kind"];
  payload: BlockPayload;
  writingSent: boolean;
}): "offer" | "putBack" | null {
  if (!dayOpen || payload.checkpoint?.mock || block.status === "completed") {
    return null;
  }

  if (block.status === "skipped") {
    return payload.skippedAt ? "putBack" : null;
  }

  if (
    writingSent ||
    (block.kind === "checkpoint" &&
      (answered ||
        (block.status === "active" &&
          goalKind === "language" &&
          payload.checkpoint?.kind !== "weekly")))
  ) {
    return null;
  }

  return "offer";
}

export function isStudyBlockSkipDayOpen({
  now,
  session,
  timeZone,
}: {
  now: Date;
  session: Pick<StudySession, "endedAt" | "localDate" | "status"> & {
    goal: Pick<Goal, "status"> | null;
  };
  timeZone: string;
}): boolean {
  return (
    !session.endedAt &&
    session.status !== "completed" &&
    (!session.goal || session.goal.status === "active") &&
    session.localDate.getTime() === getDateInTimeZone({ date: now, timeZone }).getTime()
  );
}
