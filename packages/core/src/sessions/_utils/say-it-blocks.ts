import { MINUTES_PER_REVIEW } from "../../learner/review-load";
import { PRACTICE_MINUTES_PER_QUESTION, WRITTEN_OR_SPOKEN_MINUTES } from "../block-minutes";
import {
  type BlockPayload,
  type BlockSayIt,
  type SayItLesson,
  getBlockItemIds,
  isMapReview,
  isRemedialPractice,
  toStoredSayItLesson,
} from "../block-payload";
import { type PlannedBlock, type PracticeItem } from "../session-builder";

export type SayItCandidate = Omit<BlockSayIt, "lesson" | "replacesItemIds"> & {
  lesson: SayItLesson;
  /** Open mistakes on this screen: a day that already practices one of them says it there. */
  mistakeIds: readonly string[];
};

/** Most important first: missed sentences, then sentences on skills due today, least recently said first. */
export type SayItWork = {
  candidates: readonly SayItCandidate[];
  /** Whether the study day still has room for a say-it in practice. */
  practice: boolean;
  /** Whether the study day still has room for a say-it in review. */
  review: boolean;
};

type Placed = { block: PlannedBlock; candidate: SayItCandidate };

function withSayIt({
  block,
  candidate,
  replacesItemIds,
}: {
  block: PlannedBlock;
  candidate: SayItCandidate;
  replacesItemIds: string[];
}): Placed {
  const { lesson, skillId, source } = candidate;
  const sayIt = { lesson: toStoredSayItLesson(lesson), replacesItemIds, skillId, source };

  return { block: { ...block, payload: { ...block.payload, sayIt } }, candidate };
}

function isMixedPractice({ kind, payload }: PlannedBlock): boolean {
  return (
    kind === "practice" &&
    !isRemedialPractice(payload) &&
    payload.drills.length === 0 &&
    !payload.extra &&
    !payload.fullReview &&
    !payload.refresh &&
    !payload.netScored &&
    payload.itemIds.length > 0
  );
}

function isCapsuleReview({ kind, payload }: PlannedBlock): boolean {
  return kind === "review" && !isMapReview(payload) && payload.capsules.length > 0;
}

/** Leaves at least one other question, so the block still does ordinary work too. */
function hasOtherQuestions(payload: BlockPayload, replaced: readonly string[]): boolean {
  return getBlockItemIds(payload).length > replaced.length;
}

/** A whole capsule on the sentence's skill, so its review credit goes to the same skill. */
function placeInReview(block: PlannedBlock, candidates: readonly SayItCandidate[]) {
  for (const candidate of candidates) {
    const capsule = block.payload.capsules.find(
      ({ itemIds, skillIds }) =>
        skillIds.includes(candidate.skillId) &&
        itemIds.length * MINUTES_PER_REVIEW >= WRITTEN_OR_SPOKEN_MINUTES,
    );

    if (capsule && hasOtherQuestions(block.payload, capsule.itemIds)) {
      return withSayIt({ block, candidate, replacesItemIds: [...capsule.itemIds] });
    }
  }

  return null;
}

/** The fewest last questions that take as long as saying it; a recording's questions are asked whole. */
function placeInPractice({
  block,
  candidates,
  setItemIds,
}: {
  block: PlannedBlock;
  candidates: readonly SayItCandidate[];
  setItemIds: ReadonlySet<string>;
}) {
  const [candidate] = candidates;
  const replaced: string[] = [];

  for (const itemId of block.payload.itemIds.toReversed()) {
    if (
      replaced.length * PRACTICE_MINUTES_PER_QUESTION >= WRITTEN_OR_SPOKEN_MINUTES ||
      setItemIds.has(itemId)
    ) {
      break;
    }

    replaced.unshift(itemId);
  }

  const fits = replaced.length * PRACTICE_MINUTES_PER_QUESTION >= WRITTEN_OR_SPOKEN_MINUTES;

  return candidate && fits && hasOtherQuestions(block.payload, replaced)
    ? withSayIt({ block, candidate, replacesItemIds: replaced })
    : null;
}

/**
 * Swaps, never adds: at most one say-it in the review, on a capsule's skill, and one in the first
 * mixed practice, each in place of questions that take as long. A block it can't fit keeps its
 * questions. A sentence the day's mistake practice already asks isn't said twice.
 */
export function placeSayIts({
  blocks,
  practice,
  work,
}: {
  blocks: PlannedBlock[];
  practice: readonly PracticeItem[];
  work: SayItWork | undefined;
}): PlannedBlock[] {
  if (!work) {
    return blocks;
  }

  const remedial = new Set(blocks.flatMap((block) => block.payload.mistakeIds));

  let candidates = work.candidates.filter(
    ({ mistakeIds }) => !mistakeIds.some((id) => remedial.has(id)),
  );

  const take = (placed: Placed | null) => {
    if (!placed) {
      return null;
    }

    candidates = candidates.filter((candidate) => candidate !== placed.candidate);
    return placed.block;
  };

  const reviewIndex = work.review ? blocks.findIndex((block) => isCapsuleReview(block)) : -1;
  const practiceIndex = work.practice ? blocks.findIndex((block) => isMixedPractice(block)) : -1;
  const setItemIds = new Set(practice.flatMap(({ itemId, setId }) => (setId ? [itemId] : [])));

  const review = blocks[reviewIndex];
  const reviewed = review ? take(placeInReview(review, candidates)) : null;
  const mixed = blocks[practiceIndex];

  const practiced = mixed ? take(placeInPractice({ block: mixed, candidates, setItemIds })) : null;

  return blocks.map((block, index) => {
    if (index === reviewIndex && reviewed) {
      return reviewed;
    }

    return index === practiceIndex && practiced ? practiced : block;
  });
}
