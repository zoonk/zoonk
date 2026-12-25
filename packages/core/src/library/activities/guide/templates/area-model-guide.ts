import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock, type GuideTurn } from "../guide-contract";
import {
  type GuideBuilder,
  askedCell,
  cell,
  finish,
  freeTool,
  numberNear,
  table,
  tool,
} from "../guide-turns";

type Fields = Extract<ActivityContentFor<"areaModel">["fields"], { model: "area" }>;
type Piece = { area: number; height: number; id: string; width: number };

/** More pieces than this repeat the same move, so the rest come filled in. */
const MAX_ASKED = 4;

function cut({ height, width }: Fields): Piece[] {
  return height.parts.flatMap((tall, row) =>
    width.parts.map((wide, column) => ({
      area: tall * wide,
      height: tall,
      id: `${row}:${column}`,
      width: wide,
    })),
  );
}

export const areaModelGuide: GuideBuilder<"areaModel"> = ({ content, format, words }) => {
  const { fields } = content;

  if (fields.model !== "area") {
    return { opening: [tool()], turns: [finish(content, [tool()]), freeTool(words.free)] };
  }

  const pieces = cut(fields);
  const asked = pieces.slice(Math.max(0, pieces.length - MAX_ASKED));

  const grid = (known: readonly Piece[], open: Piece | null): GuideBlock[] => [
    table(
      ["", ...fields.width.parts.map((part) => format(part, fields.unit))],
      fields.height.parts.map((part, row) => [
        cell(`row:${row}`, `**${format(part, fields.unit)}**`),
        ...pieces
          .filter(({ id }) => id.startsWith(`${row}:`))
          .map((piece) =>
            askedCell({
              id: piece.id,
              isAsked: piece === open,
              isNumber: true,
              text: known.includes(piece) ? format(piece.area) : null,
            }),
          ),
      ]),
    ),
  ];

  return {
    opening: [tool()],
    turns: [
      ...asked.map((piece): GuideTurn => {
        const product = `${format(piece.width)} × ${format(piece.height)}`;

        return {
          ask: `${product} = ?`,
          id: `piece:${piece.id}`,
          move: {
            accepts: numberNear(piece.area),
            after: grid(pieces.slice(0, pieces.indexOf(piece) + 1), piece),
            kind: "type",
            label: product,
            line: null,
            miss: null,
            unit: null,
          },
          scene: grid(pieces.slice(0, pieces.indexOf(piece)), piece),
          tell: null,
        };
      }),
      finish(content, grid(pieces, null)),
      freeTool(words.free),
    ],
  };
};
