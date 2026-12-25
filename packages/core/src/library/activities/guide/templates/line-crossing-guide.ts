import { type GuideBuilder, finish, freeTool, pick, tool } from "../guide-turns";

const OPPOSITE = { down: "up", left: "right", right: "left", up: "down" } as const;
const ACROSS = ["left", "right"] as const;
const UPRIGHT = ["up", "down"] as const;

export const lineCrossingGuide: GuideBuilder<"lineCrossing"> = ({ content, words }) => {
  const { change, feedback, lines, shift } = content.fields;
  const isAcross = shift.direction in OPPOSITE && ACROSS.some((way) => way === shift.direction);

  const shifted = [
    tool({ answer: { curve: shift.line, direction: shift.direction, kind: "curveShift" } }),
  ];

  return {
    opening: [tool()],
    turns: [
      {
        ask: words.whichLine,
        id: "line",
        move: pick(
          lines.map(({ id, label }) => ({
            id,
            isCorrect: id === shift.line,
            line: id === shift.line ? null : feedback.wrongLine,
            text: label,
          })),
        ),
        scene: [tool()],
        tell: change,
      },
      {
        ask: words.whichWay,
        id: "way",
        move: pick(
          (isAcross ? ACROSS : UPRIGHT).map((way) => ({
            id: way,
            isCorrect: way === shift.direction,
            line: way === shift.direction ? null : feedback.wrongDirection,
            scene: way === shift.direction ? shifted : null,
            text: words[way],
          })),
        ),
        scene: [tool()],
        tell: change,
      },
      finish(content, shifted),
      freeTool(words.free),
    ],
  };
};
