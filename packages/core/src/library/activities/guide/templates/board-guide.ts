import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock } from "../guide-contract";
import { type GuideBuilder, cell, finish, pick, table } from "../guide-turns";

type Content = ActivityContentFor<"board">;
type Placement = Extract<Content["fields"], { mode: "place" }>;
type Stage = keyof Placement["columns"];
type Placed = { label: string; stage: Stage };

const STAGES = ["waiting", "active", "done"] as const satisfies readonly Stage[];

function board({ columns }: Placement, placed: readonly Placed[]): GuideBlock[] {
  const stacks = STAGES.map((stage) => placed.filter((card) => card.stage === stage));
  const height = Math.max(1, ...stacks.map((stack) => stack.length));

  return [
    table(
      STAGES.map((stage) => columns[stage]),
      Array.from({ length: height }, (_, index) =>
        stacks.map((stack, column) =>
          cell(`${column}:${index}`, stack[index]?.label ?? "", stack[index] ? "done" : "plain"),
        ),
      ),
    ),
  ];
}

/** A card two columns take comes last, so no later board has to say which of them it went to. */
function inOrder({ cards }: Placement) {
  return cards.toSorted((first, second) => first.accepts.length - second.accepts.length);
}

function placementTurns(content: Content, fields: Placement, ask: string) {
  const cards = inOrder(fields);

  const placedBefore = (index: number) =>
    cards
      .slice(0, index)
      .flatMap(({ accepts, label }): Placed[] =>
        accepts[0] ? [{ label, stage: accepts[0] }] : [],
      );

  return {
    opening: board(fields, []),
    turns: [
      ...cards.map((card, index) => ({
        ask,
        id: `card:${fields.cards.indexOf(card)}`,
        move: pick(
          STAGES.map((stage) => {
            const isCorrect = card.accepts.includes(stage);

            return {
              id: stage,
              isCorrect,
              line: card.reason,
              scene: isCorrect
                ? board(fields, [...placedBefore(index), { label: card.label, stage }])
                : null,
              text: fields.columns[stage],
            };
          }),
        ),
        scene: board(fields, placedBefore(index)),
        tell: `**${card.label}.** ${card.state}`,
      })),
      finish(content, board(fields, placedBefore(cards.length))),
    ],
  };
}

export const boardGuide: GuideBuilder<"board"> = ({ content, words }) =>
  "mode" in content.fields ? placementTurns(content, content.fields, words.whereTo) : { turns: [] };
