import "server-only";
import { resolveDayBlock } from "@zoonk/core/sessions/day-block";
import { getSessionPageView } from "@zoonk/core/sessions/get-session-page-view";
import { getStudyBlockSkipOffer } from "@zoonk/core/sessions/get-study-block-skip-offer";
import { type LessonOpening } from "./lesson-opening";
import { type StudyBlockSkip, toStudyBlockSkip } from "./study-block-skip";

type SkipOfferBlock = NonNullable<Awaited<ReturnType<typeof getStudyBlockSkipOffer>>>["block"];

export async function readStudyBlockSkip(
  blockId: string | null | undefined,
  matches?: (block: SkipOfferBlock) => boolean,
): Promise<StudyBlockSkip | null> {
  if (!blockId) {
    return null;
  }

  const offer = await getStudyBlockSkipOffer(blockId);

  return offer && (!matches || matches(offer.block)) ? toStudyBlockSkip(offer.block, offer) : null;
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
