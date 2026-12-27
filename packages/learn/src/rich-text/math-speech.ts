import {
  EMPTY,
  OPERATOR_GAP,
  type Piece,
  type Read,
  arrowPiece,
  fractionPiece,
  join,
  limitsPiece,
  namedSymbol,
  negate,
  readDelimiter,
  readEscaped,
  readSymbol,
  rootPiece,
  scriptBase,
  spaced,
  stackReading,
  symbol,
} from "./math-piece";
import {
  type Cursor,
  type Reader,
  commandName,
  readText,
  skipSpaces,
  toReader,
} from "./math-reader";
import {
  ACCENTS,
  type Accent,
  LIMIT_OPERATORS,
  MINUS,
  STYLE_COMMANDS,
  TEXT_COMMANDS,
} from "./math-symbols";
import { type MathWords, type Script, spokenScript } from "./math-words";

const SPACES = /\s+/gu;
const UNDRAWN_ARGUMENTS = new Set(["begin", "color", "end", "textcolor"]);

function readTextArgument(cursor: Cursor & { doubleStruck?: boolean }): Read {
  return readText({ ...cursor, readCommand });
}

function readArgument({ at, reader, style }: Cursor): Read {
  const start = skipSpaces({ at, source: reader.source });
  const character = reader.source[start];

  if (character === undefined) {
    return { end: start, piece: EMPTY };
  }

  if (character === "{") {
    return readGroup({ from: start + 1, reader, style, until: "}" });
  }

  if (character === "\\") {
    return readCommand({ at: start, reader, style });
  }

  return { end: start + 1, piece: symbol(character === "-" ? MINUS : character) };
}

function readScript({ at, reader, style }: Cursor): Read {
  const { end, piece } = readArgument({ at, reader, style });
  const said = piece.spoken.trim();

  return {
    end,
    piece: { plain: piece.plain, spoken: spokenScript({ said, style, words: reader.words }) },
  };
}

function readLimits({ at, reader }: { at: number; reader: Reader }): Read {
  const position = { at, lower: EMPTY, upper: EMPTY };

  while (true) {
    const start = skipSpaces({ at: position.at, source: reader.source });
    const mark = reader.source[start];

    if (mark !== "^" && mark !== "_") {
      break;
    }

    const isUpper = mark === "^";
    const style = isUpper ? "superscript" : "subscript";
    const { end, piece } = readArgument({ at: start + 1, reader, style });

    position.at = end;
    position[isUpper ? "upper" : "lower"] = piece;
  }

  const { lower, upper } = position;
  return { end: position.at, piece: limitsPiece({ lower, upper, words: reader.words }) };
}

function readFraction({ at, reader }: { at: number; reader: Reader }): Read {
  const numerator = readArgument({ at, reader, style: "normal" });
  const denominator = readArgument({ at: numerator.end, reader, style: "normal" });

  return {
    end: denominator.end,
    piece: fractionPiece({
      denominator: denominator.piece,
      numerator: numerator.piece,
      words: reader.words,
    }),
  };
}

function readOptional({ at, reader }: { at: number; reader: Reader }): Read | null {
  const start = skipSpaces({ at, source: reader.source });

  return reader.source[start] === "["
    ? readGroup({ from: start + 1, reader, style: "superscript", until: "]" })
    : null;
}

function readRoot({ at, reader, style }: Cursor): Read {
  const index = readOptional({ at, reader });
  const { end, piece } = readArgument({ at: index?.end ?? at, reader, style });

  return {
    end,
    piece: rootPiece({ index: index?.piece ?? EMPTY, radicand: piece, words: reader.words }),
  };
}

function readAccented({ accent, at, reader, style }: Cursor & { accent: Accent }): Read {
  const { end, piece } = readArgument({ at, reader, style });
  const spoken = reader.words[accent](piece.spoken.trim());

  return { end, piece: { plain: piece.plain, spoken: ` ${spoken} ` } };
}

function readStack({ at, reader, style, name }: Cursor & { name: string }): Read {
  const first = readArgument({ at, reader, style });
  const second = readArgument({ at: first.end, reader, style });
  const say = stackReading(name, reader.words);
  const spoken = say({ base: second.piece.spoken.trim(), value: first.piece.spoken.trim() });
  return { end: second.end, piece: { plain: second.piece.plain, spoken: ` ${spoken} ` } };
}

function readArrow({ at, reader }: { at: number; reader: Reader }): Read {
  const below = readOptional({ at, reader });
  const above = readArgument({ at: below?.end ?? at, reader, style: "superscript" });

  return {
    end: above.end,
    piece: arrowPiece({ above: above.piece, below: below?.piece ?? EMPTY, words: reader.words }),
  };
}

/** The end of a row in a matrix or a system, with its optional gap: `\\[4pt]`. */
function readRowBreak({ at, reader }: { at: number; reader: Reader }): Read {
  // A bracket after a space starts the next row instead.
  const hasGap = reader.source[at] === "[";
  const end = (hasGap && readOptional({ at, reader })?.end) || at;
  const next = skipSpaces({ at: end, source: reader.source });
  const isLast = reader.source.startsWith(String.raw`\end{`, next);

  return { end, piece: isLast ? EMPTY : { plain: "\n", spoken: ", " } };
}

function readUnknown({ at, reader, style }: Cursor): Read {
  const start = skipSpaces({ at, source: reader.source });
  const unknown = { plain: "?", spoken: ` ${reader.words.unknown} ` };

  if (reader.source[start] !== "{") {
    return { end: start, piece: unknown };
  }

  const body = readArgument({ at: start, reader, style });
  return { end: body.end, piece: join(unknown, symbol("("), body.piece, symbol(")")) };
}

/** A color or an environment's name, and an array's columns after it: read past, never said. */
function readUndrawn({ at, name, reader, style }: Cursor & { name: string }): Read {
  const { end, piece } = readTextArgument({ at, reader, style });
  const hasColumns = name === "begin" && piece.plain === "array";

  return { end: hasColumns ? readTextArgument({ at: end, reader, style }).end : end, piece: EMPTY };
}

function readNamedCommand({
  end,
  name,
  reader,
  style,
}: {
  end: number;
  name: string;
  reader: Reader;
  style: Script;
}): Read {
  if (UNDRAWN_ARGUMENTS.has(name)) {
    return readUndrawn({ at: end, name, reader, style });
  }

  if (["frac", "dfrac", "tfrac", "cfrac"].includes(name)) {
    return scriptBase({ read: readFraction({ at: end, reader }), source: reader.source });
  }

  if (TEXT_COMMANDS.has(name)) {
    const isStarred = name === "operatorname" && reader.source[end] === "*";
    return readTextArgument({ at: isStarred ? end + 1 : end, reader, style });
  }

  if (STYLE_COMMANDS.has(name)) {
    return readArgument({ at: end, reader, style });
  }

  const accent = ACCENTS.get(name);

  if (accent) {
    return readAccented({ accent, at: end, reader, style });
  }

  switch (name) {
    case "fbox": {
      const text = readTextArgument({ at: end, reader, style });

      return {
        end: text.end,
        piece: {
          plain: text.piece.plain,
          spoken: ` ${reader.words.boxed(text.piece.spoken.trim())} `,
        },
      };
    }
    case "pmod": {
      const body = readArgument({ at: end, reader, style });

      return {
        end: body.end,
        piece: join(symbol(" ("), symbol(`${reader.words.modulo} `), body.piece, symbol(")")),
      };
    }
    case "xrightarrow":
      return readArrow({ at: end, reader });
    case "mathbb":
      return readTextArgument({ at: end, doubleStruck: true, reader, style });

    case "not":
      return negate(readArgument({ at: end, reader, style }));
    case "sqrt":
      return readRoot({ at: end, reader, style });

    case "quad":
    case "qquad":
      return { end, piece: symbol("  ") };
    default:
      break;
  }

  if (["overset", "underset", "stackrel", "dbinom", "tbinom", "binom"].includes(name)) {
    return readStack({ at: end, name, reader, style });
  }

  return (
    readDelimiter({ end, name, source: reader.source }) ??
    readSymbol({ end, name, source: reader.source, words: reader.words }) ??
    readUnknown({ at: end, reader, style })
  );
}

function readCommand({ at, reader, style }: Cursor): Read {
  const name = commandName({ at, source: reader.source });
  const end = at + 1 + name.length;

  if (name) {
    return readNamedCommand({ end, name, reader, style });
  }

  return reader.rows && reader.source[end] === "\\"
    ? readRowBreak({ at: end + 1, reader })
    : readEscaped({ at: end, source: reader.source });
}

function readToken({ at, reader, result, style }: Cursor & { result: Piece }): Read {
  const character = reader.source[at] ?? "";

  switch (character) {
    case "\\": {
      const command = readCommand({ at, reader, style });
      return { end: command.end, piece: spaced({ piece: command.piece, result, style }) };
    }
    case "{":
      return scriptBase({
        read: readGroup({ from: at + 1, reader, style, until: "}" }),
        source: reader.source,
      });
    case "^":
    case "_":
      return LIMIT_OPERATORS.has(result.plain.at(-1) ?? "")
        ? readLimits({ at, reader })
        : readScript({
            at: at + 1,
            reader,
            style: character === "^" ? "superscript" : "subscript",
          });
    case "&":
      return { end: at + 1, piece: { plain: OPERATOR_GAP, spoken: " " } };
    case " ":
    case "\n":
    case "\t":
      return { end: at + 1, piece: EMPTY };
    case "~":
      return { end: at + 1, piece: symbol(" ") };
    default: {
      const piece = namedSymbol({
        plain: character === "-" ? MINUS : character,
        words: reader.words,
      });

      return { end: at + 1, piece: spaced({ piece, result, style }) };
    }
  }
}

/** A loop, not recursion per token, so a long formula can't run out of stack. */
function readGroup({
  from,
  reader,
  style,
  until,
}: {
  from: number;
  reader: Reader;
  style: Script;
  until: "]" | "}" | null;
}): Read {
  const position = { at: from, piece: EMPTY };

  while (position.at < reader.source.length) {
    if (reader.source[position.at] === until) {
      return { end: position.at + 1, piece: position.piece };
    }

    const token = readToken({ at: position.at, reader, result: position.piece, style });
    position.at = token.end;
    position.piece = join(position.piece, token.piece);
  }

  return { end: position.at, piece: position.piece };
}

/**
 * A formula in the learner's words, as Android's `typesetMath` says it to TalkBack and as screen
 * readers read the MathML that KaTeX draws: "x squared", "1 over 4".
 */
export function speakMath({ latex, words }: { latex: string; words: MathWords }): string {
  const reader = toReader({ latex, words });
  const { piece } = readGroup({ from: 0, reader, style: "normal", until: null });

  return piece.spoken.trim().replaceAll(SPACES, " ");
}
