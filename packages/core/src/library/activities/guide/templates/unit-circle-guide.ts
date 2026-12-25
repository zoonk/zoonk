import { angleStep } from "../../angle-step";
import { type GuideBuilder, finish, freeTool, inputs, tool } from "../guide-turns";

const HALF_TURN = 180;

const at = (angle: number) => [tool({ answer: inputs({ angle }) })];

export const unitCircleGuide: GuideBuilder<"unitCircle"> = ({ content, format, words }) => {
  const { check, fields } = content;
  const { angleUnit, startAngle } = fields;

  if (check.kind !== "numeric") {
    return { opening: [tool()], turns: [finish(content, [tool()]), freeTool(words.free)] };
  }

  const isDegrees = angleUnit === "degrees";
  const angle = check.inputs?.find(({ name }) => name === "angle")?.value ?? startAngle;
  const degrees = (value: number) => (isDegrees ? value : (value * HALF_TURN) / Math.PI);
  const stepDegrees = angleStep([degrees(startAngle), degrees(angle)]);
  const step = isDegrees ? stepDegrees : (stepDegrees * Math.PI) / HALF_TURN;
  const unit = isDegrees ? "°" : "rad";

  return {
    opening: at(startAngle),
    turns: [
      ...(angle === startAngle
        ? []
        : [
            {
              ask: words.setTo(format(angle, unit)),
              id: "turn",
              move: {
                answer: angle,
                control: "angle",
                kind: "set" as const,
                line: null,
                right: { from: angle - step / 2, to: angle + step / 2 },
              },
              scene: at(startAngle),
              tell: null,
            },
          ]),
      finish(content, at(angle)),
      freeTool(words.free),
    ],
  };
};
