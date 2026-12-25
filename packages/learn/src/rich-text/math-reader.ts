import { hasRows, normalizeLatexCommands } from "./latex-source";
import { EMPTY, type Read, join, symbol } from "./math-piece";
import { toDoubleStruck } from "./math-symbols";
import { type MathWords, type Script } from "./math-words";

/** `rows` is whether a double backslash starts a new row, as in a matrix. */
export type Reader = { rows: boolean; source: string; words: MathWords };
export type Cursor = { at: number; reader: Reader; style: Script };

const COMMAND_NAME = /^\p{L}*/u;
const LEADING_SPACES = /^[ \t\r\n]*/u;
const PLAIN_TEXT = /^[^\\{}]*/u;

/** A raised ring is a degree sign (`90^\circ`); on the line it composes functions (`f \circ g`). */
const RAISED_RING = /(?<raised>\^\s*\{?\s*)\\circ(?![A-Za-z])/gu;

export function toReader({ latex, words }: { latex: string; words: MathWords }): Reader {
  const source = normalizeLatexCommands(latex).replaceAll(
    RAISED_RING,
    String.raw`$<raised>\degree`,
  );

  return { rows: hasRows(source), source, words };
}

export function skipSpaces({ at, source }: { at: number; source: string }): number {
  return at + (LEADING_SPACES.exec(source.slice(at))?.[0].length ?? 0);
}

/** The name of the command whose backslash is at `at`; empty for an escaped character. */
export function commandName({ at, source }: { at: number; source: string }): string {
  return COMMAND_NAME.exec(source.slice(at + 1))?.[0] ?? "";
}

/** Text in braces, as `\text{…}` takes it, with the commands and braces inside it. */
export function readText({
  at,
  doubleStruck = false,
  reader,
  readCommand,
  style,
}: Cursor & { doubleStruck?: boolean; readCommand: (cursor: Cursor) => Read }): Read {
  const { source } = reader;
  const start = skipSpaces({ at, source });

  if (source[start] !== "{") {
    return { end: start, piece: EMPTY };
  }

  const position = { at: start + 1, piece: EMPTY };

  while (position.at < source.length && source[position.at] !== "}") {
    const part = readTextPart({ at: position.at, doubleStruck, readCommand, reader, style });
    position.at = part.end;
    position.piece = join(position.piece, part.piece);
  }

  return { end: position.at + 1, piece: position.piece };
}

function readTextPart(
  cursor: Cursor & { doubleStruck: boolean; readCommand: (cursor: Cursor) => Read },
): Read {
  const { at, doubleStruck, reader, readCommand } = cursor;

  if (reader.source[at] === "\\") {
    return readCommand(cursor);
  }

  if (reader.source[at] === "{") {
    return readText(cursor);
  }

  const text = PLAIN_TEXT.exec(reader.source.slice(at))?.[0] ?? "";
  return { end: at + text.length, piece: symbol(doubleStruck ? toDoubleStruck(text) : text) };
}
