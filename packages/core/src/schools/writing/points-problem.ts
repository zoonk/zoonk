import { type RubricRow } from "../work/assignment-content";
import { type DecidedPoint } from "./writing-points";

/**
 * Each point is one of the rubric's, once, and shows a passage that's in the text. A text is graded on every
 * point, or on none when its teacher only writes about it.
 */
export function findPointsProblem({
  points,
  rubric,
  text,
}: {
  points: readonly DecidedPoint[];
  rubric: readonly RubricRow[];
  text: string;
}): "notItsRubric" | "pointsMissing" | null {
  const ids = new Set(points.map(({ id }) => id));

  const areAbout =
    ids.size === points.length &&
    [...ids].every((id) => rubric.some((row) => row.id === id)) &&
    points.every(({ span }) => !span || span.end <= text.length);

  if (!areAbout) {
    return "notItsRubric";
  }

  const graded = points.filter(({ level }) => level !== null).length;
  return graded === 0 || graded === rubric.length ? null : "pointsMissing";
}
