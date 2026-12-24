import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBuilder, finish, freeTool, look, tool } from "../guide-turns";

type Fields = ActivityContentFor<"geometryBoard">["fields"];

/** How far one corner goes, as a share of the shape's width or height. */
const SHIFT = 0.4;

function span(values: readonly number[]): number {
  return Math.max(...values) - Math.min(...values) || 1;
}

/** The same shape with one corner somewhere else, still where the learner could drag it. */
function withCornerMoved(fields: Fields): Fields {
  const { points } = fields;
  const corner = points.findLast((point) => point.movable);
  const across = span(points.map((point) => point.x)) * SHIFT;
  const up = span(points.map((point) => point.y)) * SHIFT;

  return {
    ...fields,
    points: points.map((point) =>
      point === corner
        ? {
            ...point,
            x: point.track === "vertical" ? point.x : point.x + across,
            y: point.track === "horizontal" ? point.y : point.y + up,
          }
        : point,
    ),
  };
}

export const geometryBoardGuide: GuideBuilder<"geometryBoard"> = ({ content, words }) => {
  const moved = [tool({ fields: withCornerMoved(content.fields) })];

  return {
    opening: [tool()],
    turns: [
      look("moved", words.cornerMoved, moved),
      finish(content, moved, [tool({ explores: true, fields: withCornerMoved(content.fields) })]),
      freeTool(words.free),
    ],
  };
};
