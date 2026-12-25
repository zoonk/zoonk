import {
  type MindMapCandidate,
  type MindMapImageCheck,
} from "@zoonk/core/mind-maps/chapter-mind-map-generation";
import { safeAsync } from "@zoonk/utils/error";

/** The steps of one map, bound to its row. */
type DrawnMapSteps = {
  check: (candidate?: MindMapCandidate) => Promise<MindMapImageCheck>;
  redraw: (corrections: string[]) => Promise<MindMapCandidate | null>;
  remove: (imageUrl: string) => Promise<void>;
  show: (candidate: MindMapCandidate) => Promise<void>;
};

/** The map keeps its picture unless the redraw passes its check with fewer mistakes. */
async function redrawMap(first: MindMapImageCheck, steps: DrawnMapSteps): Promise<boolean> {
  const candidate = await steps.redraw(first.problems);

  if (!candidate) {
    return false;
  }

  const second = await steps.check(candidate);

  if (!second.passed || (first.passed && second.mistakes >= first.mistakes)) {
    return false;
  }

  await steps.show(candidate);
  return true;
}

/**
 * Any wrong or missing word earns one corrective redraw, since a learner learns a word as the
 * picture letters it. A picture that passed is never lost to it: a redraw that fails, or can't be
 * drawn or checked, leaves it in place. Only a picture with a serious problem is dropped for the
 * outline alone. Returns whether the map still has a picture.
 */
export async function checkDrawnMap(steps: DrawnMapSteps): Promise<boolean> {
  const first = await steps.check();

  if (first.problems.length === 0 || !first.imageUrl) {
    return first.imageUrl !== null;
  }

  if (first.passed) {
    await safeAsync(() => redrawMap(first, steps));
    return true;
  }

  if (await redrawMap(first, steps)) {
    return true;
  }

  await steps.remove(first.imageUrl);
  return false;
}
