import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock } from "../guide-contract";
import {
  type GuideBuilder,
  type GuideInput,
  cell,
  finish,
  freeTool,
  inputs,
  pick,
  table,
  tool,
} from "../guide-turns";

type Content = ActivityContentFor<"board">;
type Placement = Extract<Content["fields"], { mode: "place" }>;
type Run = Exclude<Content["fields"], Placement>;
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

/** A card two columns take comes last, and no later board says which of them it went to. */
function inOrder({ cards }: Placement) {
  return cards.toSorted((first, second) => first.accepts.length - second.accepts.length);
}

function placementTurns(content: Content, fields: Placement, ask: string) {
  const cards = inOrder(fields);

  const placedBefore = (index: number) =>
    cards
      .slice(0, index)
      .flatMap(({ accepts: [stage, other], label }): Placed[] =>
        stage && !other ? [{ label, stage }] : [],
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
      finish(
        content,
        cards.some(({ accepts }) => accepts.length > 1)
          ? []
          : board(fields, placedBefore(cards.length)),
      ),
    ],
  };
}

const at = (day: number, controls: Record<string, number>) => [
  tool({ answer: inputs({ day, ...controls }) }),
];

/** The same days under one limit and then the other, each a press away. Nothing here is right or wrong. */
function runTurns(content: Content, fields: Run, words: GuideInput<"board">["words"]) {
  const { days, limits } = fields;
  const { high, low } = limits;

  const second = { limit: low, previous: high };

  return {
    after: at(days, { limit: high }),
    opening: at(0, { limit: high }),
    press: "run" as const,
    turns: [
      {
        ask: null,
        id: "second",
        move: { after: at(days, second), kind: "look" as const, press: "run" as const },
        scene: at(0, second),
        tell: words.nowAtMost(low),
      },
      finish(content, at(days, second)),
      freeTool(words.free, [tool({ answer: inputs({ day: 0, limit: high }), explores: true })]),
    ],
  };
}

export const boardGuide: GuideBuilder<"board"> = ({ content, words }) => {
  const { fields } = content;

  return "mode" in fields
    ? placementTurns(content, fields, words.whereTo)
    : runTurns(content, fields, words);
};
