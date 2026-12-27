import { type DrawingBook, type DrawingMove } from "@zoonk/core/library/drawings/drawing-contract";
import { type DrawnExplanationOf } from "@zoonk/core/library/drawings/drawn-contract";
import { buildLesson } from "../preview/preview-lesson";
import { explanationStep } from "../preview/preview-steps";

const DRAWING_ID = "0199d000-0000-7000-8000-0000000000aa";
const BALL = { height: 40, width: 40, y: 30 };

const STOPS = [
  { label: "On the left", x: 20 },
  { label: "In the middle", x: 130 },
  { label: "On the right", x: 240 },
];

const MOVE: DrawingMove = {
  id: "ball",
  kind: "drag",
  label: "Move the ball",
  stops: STOPS.map(({ label }, to) => ({ label, to })),
};

/** A ball with three stops. With `takesTwoTouches`, the middle one is only half a try. */
function ballDrawing({ takesTwoTouches }: { takesTwoTouches: boolean }): DrawingBook {
  return {
    colors: [{ day: "#028a7fff", night: "#70e5d3ff" }],
    height: 100,
    pictures: STOPS.map(({ x }, index) => ({
      shapes: [index],
      spots: [{ ...BALL, id: "ball", round: 8, x }],
    })),
    places: STOPS.map(({ label }, index) => ({
      film: [],
      ...(takesTwoTouches && index === 1 && { half: true as const }),
      label,
      moves: [MOVE],
      picture: index,
    })),
    shapes: STOPS.map(({ x }) => ({ ...BALL, fill: 0, id: "ball/box", kind: "box", round: 8, x })),
    width: 300,
  };
}

/** One try, whose ball belongs on the right. A null `press` makes each touch the try. */
export function dragLesson({
  press = null,
  takesTwoTouches = false,
}: { press?: string | null; takesTwoTouches?: boolean } = {}) {
  const drawn: DrawnExplanationOf<"try"> = {
    ask: "Take the ball to the right",
    drawing: DRAWING_ID,
    kind: "try",
    misses: [{ line: "Go on to the end.", places: [1], word: "Half way" }],
    other: { line: "It hasn't moved yet.", word: "Still there" },
    press,
    start: 0,
    works: { line: "That's the end.", places: [2], word: "There it is" },
  };

  return buildLesson(
    [
      explanationStep({ drawn, text: drawn.works.line, title: drawn.works.word }),
      explanationStep({ text: "Every ball stops somewhere.", title: "After the ball" }),
    ],
    { drawing: { ...ballDrawing({ takesTwoTouches }), icons: {}, id: DRAWING_ID } },
  );
}
