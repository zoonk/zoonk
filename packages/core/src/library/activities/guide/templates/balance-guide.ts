import { type ActivityContentFor } from "../../activity-templates";
import { type GuideTurn } from "../guide-contract";
import { type GuideBuilder, LOOK, finish, freeTool, pick, tool } from "../guide-turns";

type Fields = ActivityContentFor<"balance">["fields"];
type Equation = Fields["equation"];

export const balanceGuide: GuideBuilder<"balance"> = ({ content, order, words }) => {
  const { fields } = content;
  const { equation, steps } = fields;

  const pans = ({ left, right }: Equation) => [
    tool({ fields: { ...fields, equation: { left, right } } }),
  ];

  const last = steps.at(-1);

  const turns = steps.map((step, index): GuideTurn => {
    const before = steps[index - 1] ?? equation;
    const other = step === last ? steps[index - 1] : last;
    const id = `step:${index}`;

    if (!other) {
      return { ask: null, id, move: LOOK, scene: pans(step), tell: step.move };
    }

    return {
      ask: words.bothSides,
      id,
      move: pick(
        order(
          [
            { id: "right", isCorrect: true, scene: pans(step), text: step.move },
            {
              id: "other",
              line: step === last ? words.alreadyDone : words.comesLater,
              text: other.move,
            },
          ],
          id,
        ),
      ),
      scene: pans(before),
      tell: null,
    };
  });

  return {
    opening: pans(equation),
    turns: [...turns, finish(content, pans(last ?? equation)), freeTool(words.free)],
  };
};
