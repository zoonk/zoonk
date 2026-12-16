import { normalizeLatexCommands } from "./latex-source";
import {
  EMPTY,
  type Piece,
  type Read,
  commandSymbol,
  join,
  namedSymbol,
  negate,
  readEscaped,
  scriptBase,
  spaced,
  stackReading,
  symbol,
} from "./math-piece";
import {
  ACCENTS,
  type Accent,
  MINUS,
  STYLE_COMMANDS,
  TEXT_COMMANDS,
  toDoubleStruck,
} from "./math-symbols";
import { type MathWords, type Script, spokenRoot, spokenScript } from "./math-words";

type Reader = { source: string; words: MathWords };
type Cursor = { at: number; reader: Reader; style: Script };

const SPACES = /\s+/gu;
const COMMAND_NAME = /^\p{L}*/u;
const LEADING_SPACES = /^[ \t\r\n]*/u;

function skipSpaces({ at, source }: { at: number; source: string }): number {
  return at + (LEADING_SPACES.exec(source.slice(at))?.[0].length ?? 0);
}

function readTextArgument({
  at,
  reader,
  style,
  doubleStruck = false,
}: Cursor & { doubleStruck?: boolean }): Read {
  const { source } = reader;
  const start = skipSpaces({ at, source });

  if (source[start] !== "{") {
    return { end: start, piece: EMPTY };
  }

  const position = { at: start + 1, piece: EMPTY };

  while (position.at < source.length && source[position.at] !== "}") {
    const current = source[position.at];

    if (current === "\\" || current === "{") {
      const nested =
        current === "\\"
          ? readCommand({ at: position.at, reader, style })
          : readTextArgument({ at: position.at, doubleStruck, reader, style });

      position.at = nested.end;
      position.piece = join(position.piece, nested.piece);
    } else {
      const from = position.at;

      while (position.at < source.length && !String.raw`\{}`.includes(source[position.at] ?? "")) {
        position.at += 1;
      }

      const text = source.slice(from, position.at);
      position.piece = join(position.piece, symbol(doubleStruck ? toDoubleStruck(text) : text));
    }
  }

  return { end: position.at + 1, piece: position.piece };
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

function readFraction({ at, reader }: { at: number; reader: Reader }): Read {
  const numerator = readArgument({ at, reader, style: "normal" });
  const denominator = readArgument({ at: numerator.end, reader, style: "normal" });

  const spoken = reader.words.fraction({
    denominator: denominator.piece.spoken.trim(),
    numerator: numerator.piece.spoken.trim(),
  });

  return {
    end: denominator.end,
    piece: { plain: `${numerator.piece.plain}⁄${denominator.piece.plain}`, spoken: ` ${spoken} ` },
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

  const spoken = spokenRoot({
    index: index?.piece.spoken.trim() ?? "",
    radicand: piece.spoken.trim(),
    words: reader.words,
  });

  return {
    end,
    piece: { plain: `${index?.piece.plain ?? ""}√${piece.plain}`, spoken: ` ${spoken} ` },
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
  const label = above.piece.spoken.trim();
  const lower = below?.piece.spoken.trim();

  const base = label
    ? reader.words.above({ base: reader.words.arrow, value: label })
    : reader.words.arrow;

  const spoken = lower ? reader.words.below({ base, value: lower }) : base;
  return { end: above.end, piece: { plain: "→", spoken: ` ${spoken} ` } };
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
  if (["color", "textcolor", "begin", "end"].includes(name)) {
    return { end: readTextArgument({ at: end, reader, style }).end, piece: EMPTY };
  }

  if (["frac", "dfrac", "tfrac", "cfrac"].includes(name)) {
    return scriptBase({ read: readFraction({ at: end, reader }), source: reader.source });
  }

  if (TEXT_COMMANDS.has(name)) {
    return readTextArgument({ at: end, reader, style });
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

  const piece = commandSymbol({ end, name, source: reader.source, words: reader.words });
  return piece ? { end, piece } : readUnknown({ at: end, reader, style });
}

function readCommand({ at, reader, style }: Cursor): Read {
  const name = COMMAND_NAME.exec(reader.source.slice(at + 1))?.[0] ?? "";
  const end = at + 1 + name.length;

  return name
    ? readNamedCommand({ end, name, reader, style })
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
      return readScript({ at: at + 1, reader, style: "superscript" });
    case "_":
      return readScript({ at: at + 1, reader, style: "subscript" });
    case " ":
    case "&":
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
  const reader = { source: normalizeLatexCommands(latex), words };
  const { piece } = readGroup({ from: 0, reader, style: "normal", until: null });

  return piece.spoken.trim().replaceAll(SPACES, " ");
}
