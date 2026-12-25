import {
  BINARY_OPERATORS,
  DELIMITER_COMMANDS,
  FUNCTIONS,
  RELATIONS,
  SPOKEN_SYMBOLS,
  SYMBOLS,
  UNSPOKEN_COMMANDS,
} from "./math-symbols";
import { type MathWords, type Script, spokenLimits, spokenRoot } from "./math-words";

/** `plain` is the formula as drawn, which decides where operators get their spaces. */
export type Piece = { plain: string; spoken: string };

export const EMPTY: Piece = { plain: "", spoken: "" };
export const OPERATOR_GAP = "\u2005";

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

  if (isBinary && (last === undefined || `${OPERATOR_GAP}\n([{,`.includes(last))) {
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
    case "∘":
      return { plain, spoken: ` ${words.composed} ` };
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

const EMPTY_DELIMITER = /^[ \t\r\n]*\./u;

/** A command that sizes a bracket says nothing, and neither does a dot after it, which is no bracket. */
export function readDelimiter({
  end,
  name,
  source,
}: {
  end: number;
  name: string;
  source: string;
}): Read | null {
  if (!DELIMITER_COMMANDS.has(name)) {
    return null;
  }

  const empty = EMPTY_DELIMITER.exec(source.slice(end))?.[0] ?? "";
  return { end: end + empty.length, piece: EMPTY };
}

export function readSymbol({
  end,
  name,
  source,
  words,
}: {
  end: number;
  name: string;
  source: string;
  words: MathWords;
}): Read | null {
  if (UNSPOKEN_COMMANDS.has(name)) {
    return { end, piece: EMPTY };
  }

  if (FUNCTIONS.has(name)) {
    return { end, piece: functionName({ end, name, source }) };
  }

  const plain = SYMBOLS.get(name);
  return plain ? { end, piece: namedSymbol({ plain, words }) } : null;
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

export function fractionPiece({
  denominator,
  numerator,
  words,
}: {
  denominator: Piece;
  numerator: Piece;
  words: MathWords;
}): Piece {
  const spoken = words.fraction({
    denominator: denominator.spoken.trim(),
    numerator: numerator.spoken.trim(),
  });

  return { plain: `${numerator.plain}⁄${denominator.plain}`, spoken: ` ${spoken} ` };
}

export function rootPiece({
  index,
  radicand,
  words,
}: {
  index: Piece;
  radicand: Piece;
  words: MathWords;
}): Piece {
  const spoken = spokenRoot({
    index: index.spoken.trim(),
    radicand: radicand.spoken.trim(),
    words,
  });

  return { plain: `${index.plain}√${radicand.plain}`, spoken: ` ${spoken} ` };
}

/** What a sum or an integral starts and ends at. */
export function limitsPiece({
  lower,
  upper,
  words,
}: {
  lower: Piece;
  upper: Piece;
  words: MathWords;
}): Piece {
  return {
    plain: lower.plain + upper.plain,
    spoken: spokenLimits({ lower: lower.spoken.trim(), upper: upper.spoken.trim(), words }),
  };
}

export function arrowPiece({
  above,
  below,
  words,
}: {
  above: Piece;
  below: Piece;
  words: MathWords;
}): Piece {
  const label = above.spoken.trim();
  const lower = below.spoken.trim();
  const base = label ? words.above({ base: words.arrow, value: label }) : words.arrow;
  const spoken = lower ? words.below({ base, value: lower }) : base;

  return { plain: "→", spoken: ` ${spoken} ` };
}
