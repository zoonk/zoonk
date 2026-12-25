import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock } from "../guide-contract";
import { type GuideBuilder, finish, offer, pick, row, rows } from "../guide-turns";

type Step = ActivityContentFor<"processOrder">["fields"]["steps"][number];

function chain(placed: readonly Step[], isOpen: boolean): GuideBlock[] {
  return [
    rows("number", [
      ...placed.map((step) => row(step.id, step.text, "done", { icon: step.icon ?? null })),
      ...(isOpen ? [row("next", null, "now")] : []),
    ]),
  ];
}

export const processOrderGuide: GuideBuilder<"processOrder"> = ({ content, order, words }) => {
  const { steps } = content.fields;

  // The last step has nothing left to be told apart from, so it lands by itself.
  const asked = steps.slice(1, -1);

  return {
    opening: chain(steps.slice(0, 1), false),
    turns: [
      ...asked.map((step) => {
        const index = steps.indexOf(step);

        return {
          ask: words.next,
          id: `place:${step.id}`,
          move: pick(
            offer(step, steps.slice(index + 1), { order }).map((offered) => ({
              id: offered.id,
              isCorrect: offered === step,
              line: offered === step ? (step.why ?? null) : words.comesLater,
              scene: offered === step ? chain(steps.slice(0, index + 1), false) : null,
              text: offered.text,
            })),
          ),
          scene: chain(steps.slice(0, index), true),
          tell: null,
        };
      }),
      finish(content, chain(steps, false)),
    ],
  };
};
