import { type ActivityContentFor } from "../../activity-templates";
import { combine, isDominantPhenotype, isFillable } from "../../templates/combination-grid";
import { type GuideBlock, type GuideTurn } from "../guide-contract";
import {
  type GuideBuilder,
  askedCell,
  cell,
  finish,
  freeTool,
  offer,
  pick,
  table,
  tool,
} from "../guide-turns";

type Fields = ActivityContentFor<"combinationGrid">["fields"];
type Square = { column: number; id: string; row: number; value: string };

/** Later squares repeat the same move, so a bigger grid comes with the rest filled in. */
const MAX_ASKED = 4;

const SIGN = { alleles: "+", product: "×", sum: "+" } as const;

function squares(fields: Fields): Square[] {
  return fields.rows.values.flatMap((first: number | string, row) =>
    fields.columns.values.map((second: number | string, column) => ({
      column,
      id: `${row}:${column}`,
      row,
      value: combine(fields, first, second),
    })),
  );
}

function grid(fields: Fields, asked: Square | null, filled: readonly Square[]): GuideBlock[] {
  const shown = new Map(filled.map((square) => [square.id, square.value]));

  return [
    table(
      ["", ...fields.columns.values.map(String)],
      fields.rows.values.map((name: number | string, row) => [
        cell(`row:${row}`, `**${name}**`),
        ...fields.columns.values.map((_, column) => {
          const id = `${row}:${column}`;
          return askedCell({ id, isAsked: id === asked?.id, text: shown.get(id) ?? null });
        }),
      ]),
      fields.title,
    ),
  ];
}

function explain(fields: Fields, { column, row, value }: Square): string {
  const sum = `${fields.rows.values[row]} ${SIGN[fields.rule]} ${fields.columns.values[column]}`;

  const shows =
    fields.rule === "alleles"
      ? `: ${isDominantPhenotype(value) ? fields.traits.dominant : fields.traits.recessive}`
      : "";

  return `${sum} = ${value}${shows}`;
}

export const combinationGridGuide: GuideBuilder<"combinationGrid"> = ({
  content,
  order,
  words,
}) => {
  const { fields } = content;

  if (!isFillable(fields)) {
    return { opening: [tool()], turns: [finish(content, [tool()]), freeTool(words.free)] };
  }

  const all = squares(fields);
  const asked = all.slice(Math.max(1, all.length - MAX_ASKED));
  const values = [...new Set(all.map(({ value }) => value))].map((value) => ({ id: value, value }));
  const full = grid(fields, null, all);

  return {
    opening: grid(fields, null, all.slice(0, all.length - asked.length)),
    turns: [
      ...asked.map((square): GuideTurn => {
        const before = all.slice(0, all.indexOf(square));
        const right = { id: square.value, value: square.value };
        const others = values.filter(({ value }) => value !== square.value);

        return {
          ask: words.goesHere,
          id: `square:${square.id}`,
          move: pick(
            offer(right, others, { order }).map(({ id, value }) => ({
              id,
              isCorrect: value === square.value,
              line: value === square.value ? explain(fields, square) : null,
              scene: value === square.value ? grid(fields, square, [...before, square]) : null,
              text: value,
            })),
          ),
          scene: grid(fields, square, before),
          tell: null,
        };
      }),
      finish(content, full),
    ],
  };
};
