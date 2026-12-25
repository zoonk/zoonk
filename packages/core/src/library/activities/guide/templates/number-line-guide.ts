import { type GuideTurn } from "../guide-contract";
import { type GuideBuilder, look, tool } from "../guide-turns";

export const numberLineGuide: GuideBuilder<"numberLine"> = ({ content, format }) => {
  const { check, fields } = content;
  const { moves, start, step } = fields;

  const jumps = moves.map((move, index) => ({
    ...move,
    from: moves.slice(0, index).reduce((sum, { by }) => sum + by, start),
  }));

  const turns = jumps.map((jump, index): GuideTurn => {
    const landing = jump.from + jump.by;
    const sum = `${format(jump.from)} ${jump.by < 0 ? "−" : "+"} ${format(Math.abs(jump.by))}`;

    return {
      ask: `${sum} = ?`,
      id: `jump:${index}`,
      move: {
        answer: landing,
        control: "position",
        kind: "set",
        line: null,
        right: { from: landing - step / 2, to: landing + step / 2 },
      },
      scene: [
        tool({
          answer: { kind: "numeric", value: jump.from },
          fields: { ...fields, moves: [{ by: jump.by }], start: jump.from },
        }),
      ],
      tell: jump.label ?? (index === 0 ? content.prompt : null),
    };
  });

  return {
    opening: [tool()],
    turns: [
      ...turns,
      look("ending", "explanation" in check ? check.explanation : null, [tool({ explores: true })]),
    ],
  };
};
