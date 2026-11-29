import "server-only";
import { resolveDayBlock } from "@zoonk/core/sessions/day-block";
import { getSessionPageView } from "@zoonk/core/sessions/get-session-page-view";
import { type StudyBlock } from "@zoonk/learn/session/session-types";
import { type LessonOpening } from "./lesson-opening";
import { type StudyBlockSkip, toStudyBlockSkip } from "./study-block-skip";

export async function readStudyBlockSkip(
  blockId: string | null | undefined,
  matches?: (block: StudyBlock) => boolean,
): Promise<StudyBlockSkip | null> {
  if (!blockId) {
    return null;
  }

  const day = await getSessionPageView({ blockId });

  if (day.status !== "ready") {
    return null;
  }

  const block = day.session.blocks.find((row) => row.id === blockId);

  return block?.skip === "offer" && (!matches || matches(block))
    ? toStudyBlockSkip(block, { goalId: day.goal.id, localDate: day.localDate })
    : null;
}

async function readPlannedLessonSkip({
  goalId,
  shownDate,
  ref,
}: Extract<StudyBlockSkip["target"], { kind: "ref" }>): Promise<StudyBlockSkip | null> {
  const result = await getSessionPageView({ goalId });

  if (
    (result.status !== "ready" && result.status !== "unstarted") ||
    result.localDate.toISOString().slice(0, 10) !== shownDate
  ) {
    return null;
  }

  const resolved = resolveDayBlock({
    blocks: result.status === "ready" ? result.session.blocks : result.day.blocks,
    ref,
  });

  return resolved.status === "resolved" && resolved.block.skip === "offer"
    ? toStudyBlockSkip(resolved.block, { goalId, localDate: result.localDate })
    : null;
}

export function readLessonSkip({
  blockId,
  lessonId,
  opening,
}: {
  blockId: string | undefined;
  lessonId: string;
  opening: LessonOpening;
}): Promise<StudyBlockSkip | null> {
  if (
    opening &&
    opening !== "invalid" &&
    "goalId" in opening &&
    opening.target?.kind === "ref" &&
    opening.target.ref.lessonId === lessonId
  ) {
    return readPlannedLessonSkip({
      ...opening.target,
      goalId: opening.goalId,
      shownDate: opening.shownDate,
    });
  }

  return readStudyBlockSkip(blockId, (block) => block.lessonId === lessonId);
}
