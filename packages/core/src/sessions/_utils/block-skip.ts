import { type Goal, type StudySession, type StudySessionBlock } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getWritingAttemptId } from "../../exams/essays/_utils/writing-attempt-id";
import { type BlockPayload, getBlockItemIds, isCallCheckpoint } from "../block-payload";

export function getProtectedBlockAnswer({
  kind,
  payload,
}: {
  kind: StudySessionBlock["kind"];
  payload: BlockPayload;
}): { attemptId: string } | { itemIds: string[] } | null {
  if (kind === "checkpoint" && payload.checkpoint?.weeklyActivity !== "trickster") {
    const itemIds = getBlockItemIds(payload);
    return itemIds.length > 0 ? { itemIds } : null;
  }

  const [itemId] = payload.itemIds;
  const admissionId = payload.writing?.admissionId;

  return kind === "produce" && itemId && admissionId
    ? { attemptId: getWritingAttemptId({ admissionId, itemId }) }
    : null;
}

export function getBlockSkip({
  block,
  dayOpen,
  goalKind,
  hasProtectedAnswer = false,
  payload,
}: {
  block: Pick<StudySessionBlock, "kind" | "status">;
  dayOpen: boolean;
  goalKind?: Goal["kind"] | null;
  hasProtectedAnswer?: boolean;
  payload: BlockPayload;
}): "offer" | "putBack" | null {
  if (!dayOpen || payload.checkpoint?.mock || block.status === "completed") {
    return null;
  }

  if (block.status === "skipped") {
    return payload.skippedAt ? "putBack" : null;
  }

  if (
    hasProtectedAnswer ||
    (block.kind === "checkpoint" &&
      (payload.checkpointAnswers.length > 0 ||
        (block.status === "active" &&
          isCallCheckpoint({ checkpoint: payload.checkpoint, goalKind }))))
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
