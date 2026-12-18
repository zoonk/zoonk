import {
  type SituationShown,
  drawSituation,
} from "@zoonk/core/library/simulations/situation-drawing";
import {
  type Situation,
  type SituationFactValues,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { ShapesFigure } from "../../../activities/formula-model/model-shapes";

/** A situation's `drawing` view at the state a screen shows, over a faint `ghost` of an earlier one. */
export function SituationDrawing({
  facts,
  ghost,
  shown,
  situation,
}: {
  facts?: SituationFactValues;
  ghost?: SituationShown | null;
  shown: SituationShown | null;
  situation: Situation;
}) {
  const items = shown ? drawSituation(situation, shown, facts) : null;

  if (!items) {
    return null;
  }

  return (
    <figure className="w-full" data-slot="situation-drawing">
      <ShapesFigure ghost={ghost ? drawSituation(situation, ghost, facts) : null} items={items} />
      {situation.view.kind === "drawing" && (
        <figcaption className="sr-only">{situation.view.alt}</figcaption>
      )}
    </figure>
  );
}
