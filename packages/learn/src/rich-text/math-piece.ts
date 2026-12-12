import {
  BINARY_OPERATORS,
  FUNCTIONS,
  RELATIONS,
  SPOKEN_SYMBOLS,
  SYMBOLS,
  UNSPOKEN_COMMANDS,
} from "./math-symbols";
import { type MathWords, type Script } from "./math-words";

/** `plain` is the formula as drawn, which decides where operators get their spaces. */
export type Piece = { plain: string; spoken: string };

export const EMPTY: Piece = { plain: "", spoken: "" };
const OPERATOR_GAP = "\u2005";

export function symbol(text: string): Piece {
  return { plain: text, spoken: SPOKEN_SYMBOLS.get(text) ?? text };
}

export function join(...pieces: Piece[]): Piece {
  return pieces.reduce(
    (all, piece) => ({ plain: all.plain + piece.plain, spoken: all.spoken + piece.spoken }),
    EMPTY,
  );
}

/**
 * A relation or operator gets a space on each side (not in an exponent or index). A sign that
 * starts an expression or follows an operator, a bracket or a comma stays with its number: "−3".
 */
export function spaced({
  piece,
  result,
  style,
}: {
  piece: Piece;
  result: Piece;
  style: Script;
}): Piece {
  const isBinary = BINARY_OPERATORS.has(piece.plain);

  if (style !== "normal" || !(isBinary || RELATIONS.has(piece.plain))) {
    return piece;
  }

  const last = result.plain.at(-1);

  if (isBinary && (last === undefined || `${OPERATOR_GAP}([{,`.includes(last))) {
    return piece;
  }

  const gap = { plain: OPERATOR_GAP, spoken: " " };
  return join(gap, piece, gap);
}

export function namedSymbol({ plain, words }: { plain: string; words: MathWords }): Piece {
  switch (plain) {
    case "⟶":
      return { plain, spoken: ` ${words.arrow} ` };
    case "⌊":
      return { plain, spoken: ` ${words.floor} ` };
    case "⌈":
      return { plain, spoken: ` ${words.ceiling} ` };
    case "⌋":
    case "⌉":
      return { plain, spoken: " " };
    case "⊻":
      return { plain, spoken: ` ${words.xor} ` };
    case "∧":
      return { plain, spoken: ` ${words.both} ` };
    case "∨":
      return { plain, spoken: ` ${words.either} ` };
    case "∴":
      return { plain, spoken: ` ${words.therefore} ` };
    case "∵":
      return { plain, spoken: ` ${words.because} ` };
    case "mod":
      return { plain, spoken: ` ${words.modulo} ` };
    default:
      return symbol(plain);
  }
}

export type Read = { end: number; piece: Piece };

const APPLIED_ARGUMENT = /[\p{L}\p{N}\\{]/u;

function functionName({ end, name, source }: { end: number; name: string; source: string }) {
  const next = source.slice(end).trimStart()[0];
  const isApplied = next !== undefined && APPLIED_ARGUMENT.test(next);

  return isApplied ? { plain: `${name}\u2006`, spoken: `${name} ` } : symbol(name);
}

export function stackReading(name: string, words: MathWords) {
  if (name.endsWith("binom")) {
    return words.choose;
  }

  return name === "underset" ? words.below : words.above;
}

export function readEscaped({ at, source }: { at: number; source: string }): Read {
  const character = source[at];

  if (character === undefined || character === "!") {
    return { end: Math.min(at + 1, source.length), piece: EMPTY };
  }

  return { end: at + 1, piece: symbol(",;: \\".includes(character) ? " " : character) };
}

export function commandSymbol({
  end,
  name,
  source,
  words,
}: {
  end: number;
  name: string;
  source: string;
  words: MathWords;
}): Piece | null {
  if (UNSPOKEN_COMMANDS.has(name)) {
    return EMPTY;
  }

  if (FUNCTIONS.has(name)) {
    return functionName({ end, name, source });
  }

  const plain = SYMBOLS.get(name);
  return plain ? namedSymbol({ plain, words }) : null;
}

export function negate({ end, piece }: Read): Read {
  const negated = `${piece.plain}\u0338`.normalize("NFC");
  return { end, piece: negated.length === 1 ? symbol(negated) : join(symbol("¬"), piece) };
}

export function scriptBase({ read, source }: { read: Read; source: string }): Read {
  const { end, piece } = read;
  const next = source.slice(end).trimStart()[0];

  if (
    (next !== "^" && next !== "_") ||
    piece.plain.length < 2 ||
    (piece.spoken === piece.plain && /^[\d.,]+$/u.test(piece.plain))
  ) {
    return read;
  }

  return { end, piece: { ...piece, spoken: `${piece.spoken.trimEnd()}, ` } };
}
