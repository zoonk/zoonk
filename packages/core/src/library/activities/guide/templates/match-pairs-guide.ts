import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock } from "../guide-contract";
import { type GuideBuilder, finish, offer, pick, row, rows } from "../guide-turns";

type Pair = ActivityContentFor<"matchPairs">["fields"]["pairs"][number];

function solved(pairs: readonly Pair[]): GuideBlock {
  return {
    facts: pairs.map(({ left, right }) => ({ label: left, state: "plain", value: right })),
    kind: "facts",
  };
}

export const matchPairsGuide: GuideBuilder<"matchPairs"> = ({ content, order }) => {
  const { pairs } = content.fields;
  const [example, ...asked] = pairs;

  return {
    opening: example ? [solved([example])] : [],
    turns: [
      ...order(asked, "pairs").map((pair) => ({
        ask: content.prompt,
        id: `pair:${pair.id}`,
        move: pick(
          offer(
            pair,
            pairs.filter((other) => other !== pair),
            { order },
          ).map(({ id, left, right, why }) => ({
            id,
            isCorrect: id === pair.id,
            line: id === pair.id ? (why ?? null) : `${left} → ${right}`,
            text: right,
          })),
        ),
        scene: [rows("none", [row(pair.id, pair.left, "plain")])],
        tell: null,
      })),
      finish(content, [solved(pairs)]),
    ],
  };
};
