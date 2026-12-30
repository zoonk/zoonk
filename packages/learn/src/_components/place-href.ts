import { type StageCloser } from "@zoonk/core/plans/stage-contract";

type PlaceLinks = {
  fight: (planItemId: string) => string;
  /** Where a call that's next is the cover, with Start; null on that page itself. */
  learn: string | null;
  stage: (stageId: number) => string;
};

/**
 * What a place of the plan opens, on the road and in All stages alike: a number its stage, and the
 * Trickster his intro, or his result once he was fought. A call opens only while it's next. Null
 * can't be pressed.
 */
export function getPlaceHref({
  closer,
  isNext,
  links,
  stageId,
}: {
  closer: Pick<StageCloser, "kind" | "planItemId"> | null;
  isNext: boolean;
  links: PlaceLinks;
  stageId: number;
}): string | null {
  if (!closer) {
    return links.stage(stageId);
  }

  if (closer.kind === "trickster") {
    return closer.planItemId && links.fight(closer.planItemId);
  }

  return isNext ? links.learn : null;
}
