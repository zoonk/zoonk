import {
  type DayStep,
  type StudyBlock,
  type StudySession,
} from "@zoonk/learn/session/session-types";

/** A review of mind maps opens its deck instead. */
function isQuestionBlock(block: DayStep): boolean {
  return block.kind !== "learn" && block.screen === "session" && !block.maps;
}

/** A finished one is read again, so its row on Today opens the same maps. */
export function findMapReview({
  blockId,
  session,
}: {
  blockId: string | null;
  session: StudySession;
}) {
  if (!blockId) {
    return session.blocks.find((block) => block.status === "active" && block.maps) ?? null;
  }

  return (
    session.blocks.find(
      (block) =>
        block.id === blockId &&
        block.maps &&
        (block.status === "active" || block.status === "completed"),
    ) ?? null
  );
}

export function findOpenedBlock({
  blockId,
  session,
}: {
  blockId: string | null;
  session: StudySession;
}) {
  return (
    session.blocks.find(
      (block) => block.id === blockId && (block.status === "active" || block.status === "pending"),
    ) ?? null
  );
}

export function findActiveQuestionBlock({
  opened,
  session,
}: {
  opened: StudyBlock | null;
  session: StudySession;
}) {
  if (opened) {
    return opened.status === "active" && isQuestionBlock(opened) ? opened : null;
  }

  return session.blocks.find((block) => block.status === "active" && isQuestionBlock(block));
}
