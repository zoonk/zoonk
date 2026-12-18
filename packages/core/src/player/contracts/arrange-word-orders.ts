import { NO_SPACE_SCRIPT, normalizePunctuation } from "@zoonk/utils/string";
import {
  type ArrangeText,
  normalizeArrangeWord,
  segmentArrangeWords,
} from "./arrange-words-answers";

const SEPARATOR = "\u0000";

type Tile = { key: string; text: string };

function keyLength(tiles: readonly Tile[]): number {
  return tiles.reduce((length, tile) => length + tile.key.length, 0);
}

/**
 * The tiles that spell each piece (text between spaces) in order, each tile used at most once, or
 * null. A piece is one tile or, in a script written without spaces, several; a piece of punctuation
 * alone spells nothing. `spelling` holds the tiles already spelling the first piece.
 */
function spellWithTiles({
  pieces,
  spelling = [],
  tiles,
}: {
  pieces: readonly Tile[];
  spelling?: readonly Tile[];
  tiles: readonly Tile[];
}): Tile[][] | null {
  const [piece, ...rest] = pieces;

  if (!piece) {
    return [];
  }

  const left = piece.key.slice(keyLength(spelling));

  if (!left) {
    const after = spellWithTiles({ pieces: rest, tiles });
    return after && spelling.length > 0 ? [[...spelling], ...after] : after;
  }

  const allowJoinedTiles = NO_SPACE_SCRIPT.test(piece.text);

  for (const [index, tile] of tiles.entries()) {
    const spelled =
      tile.key && (allowJoinedTiles ? left.startsWith(tile.key) : left === tile.key)
        ? spellWithTiles({
            pieces,
            spelling: [...spelling, tile],
            tiles: tiles.toSpliced(index, 1),
          })
        : null;

    if (spelled) {
      return spelled;
    }
  }

  return null;
}

const OPENING = /^[\p{Quotation_Mark}\p{Ps}]+/u;
const CLOSING = /[\p{Quotation_Mark}\p{Pe}]+$/u;

/**
 * The answer's own capitals and punctuation around the tile's word, with the tile's quotes and
 * brackets: a reviewed answer may come wrapped in quotes the sentence never had. Text written
 * without spaces keeps the tile, since a note such as "（を）" would read as part of it.
 */
function writePiece({ piece, tile }: { piece: Tile; tile: Tile }): string {
  if (NO_SPACE_SCRIPT.test(piece.text)) {
    return tile.text;
  }

  const bare = piece.text.replace(OPENING, "").replace(CLOSING, "");
  return `${OPENING.exec(tile.text)?.[0] ?? ""}${bare}${CLOSING.exec(tile.text)?.[0] ?? ""}`;
}

function toTile(word: string): Tile {
  return { key: normalizeArrangeWord(word), text: word };
}

function toOrderKey(tiles: readonly Tile[]): string {
  return tiles.map((tile) => tile.key).join(SEPARATOR);
}

/**
 * Keeps the other answers a learner can build from the bank, as its screen splits and compares them,
 * each answer once: the text's tiles and the bank's `distractors`, each used at most once. That is
 * another order, one that leaves a tile out (a subject pronoun the language drops) or one with a
 * distractor in it (a synonym); the review decides which are right. A piece one tile spells keeps
 * the answer's own capitals and punctuation, since a conversation shows the reply as sent. A piece
 * spelled by several tiles (Japanese, which the screen splits by context) is written as those tiles
 * between spaces, so splitting the kept answer as the screen does gives back exactly its tiles.
 */
export function keepOtherArrangeOrders({
  distractors = [],
  kind,
  orders,
  text,
}: ArrangeText & { distractors?: readonly string[]; orders: readonly string[] }): string[] {
  const textTiles = segmentArrangeWords({ kind, text }).map((word) => toTile(word));

  if (textTiles.some((tile) => !tile.key)) {
    return [];
  }

  const tiles = [
    ...textTiles,
    ...distractors.map((word) => toTile(word)).filter((tile) => tile.key),
  ];

  const seen = new Set([toOrderKey(textTiles)]);

  return orders.flatMap((order) => {
    const pieces = normalizePunctuation(order)
      .split(/\s+/u)
      .map((piece) => toTile(piece));

    const spelled = spellWithTiles({ pieces, tiles });
    const key = spelled && toOrderKey(spelled.flat());

    if (!spelled || spelled.length === 0 || !key || seen.has(key)) {
      return [];
    }

    seen.add(key);

    const spelledPieces = pieces.filter((piece) => piece.key);

    return [
      spelled
        .map((group, index) => {
          const [tile] = group;
          const piece = spelledPieces[index];

          return group.length === 1 && tile && piece
            ? writePiece({ piece, tile })
            : group.map((part) => part.text).join(" ");
        })
        .join(" "),
    ];
  });
}
