import { type LineRange, readFenceInfo } from "@zoonk/utils/code-fence";
import { type SessionPart, readSession } from "@zoonk/utils/command-lines";
import { readMarkdownTable } from "@zoonk/utils/markdown-table";
import { findLanguage } from "../../library/activities/programs/program-languages";
import { toCodeLines } from "./_utils/code-lines";
import { isFenceEnd, readFenceStart } from "./_utils/fence-lines";
import { unwrapProse } from "./_utils/unwrap-prose";
import {
  type BlockKind,
  type Material,
  type MaterialBlock,
  type MaterialPage,
  type MaterialPiece,
} from "./material-contract";

const HEADING = /^(?<marks>#{1,6})\s+(?<words>.+)$/u;
const OPTIONAL = /\b(?:advanced|bonus|extra credit|go(?:ing)? further|optional|stretch)\b/iu;
const SAYS_OUTPUT = /\b(?:expect(?:ed)?|logs?|output|prints?|returns?|see|shows?)\b/iu;
const FILE_NAME = /^(?!https?:)[^\s:]*(?:\/|\.)[^\s:]*$|^(?:Dockerfile|Makefile|Procfile)$/u;
const IN_BACKTICKS = /`(?<said>[^`\s]{1,300})`/gu;
/** Said in the line that leads to a block: "Update `src/app.ts`:". One without a folder is often just talked about. */
const SAID_FILE = /\/.*\.[a-z]{1,8}$/iu;
/** What a title adds after the file: `.env.local (for local override)`. */
const ASIDE = /\s+\(.*\)$/u;
const PLAIN: ReadonlySet<string> = new Set(["", "log", "output", "plaintext", "text", "txt"]);
const SHELLS: ReadonlySet<string> = new Set(["cmd", "powershell", "ps1", "terminal", "zsh"]);
const EXTENSION = /(?<!\.env)\.(?<extension>[a-z]{1,8})$/iu;
/** How a line someone types starts, for a block that doesn't say what it is. */
const TYPED =
  /^\s*(?:sudo )?(?:brew|bun|bunx|cargo|cd|composer|curl|deno|docker|gem|git|go|kubectl|mkdir|node|npm|npx|pip3?|pnpm|python3?|uv|uvx|wget|yarn) \S/u;

/** A command starts with a program's name, after any values set for it alone. */
const COMMAND = /^\s*(?:\$ )?(?:[A-Z_][A-Z\d_]*=\S*\s+)*[\w./~@-]+(?:\s|$)/u;
/** What goes in a file such as `.env`, which docs often fence as a shell's. */
const SETTING = /^\s*[A-Z_][A-Z\d_]*=/u;
const COMMENTED_FILE = /^\s*#\s*(?<file>\S*\.\S+)\s*$/u;

/** `Email: ana@example.com`, over the next field of a form and what goes in it. */
const FIELD = /^\p{L}[\p{L} ]{1,24}: \S/u;
const MOST_FIELDS = 6;

/** What goes in several fields is copied one by one, so it isn't a block someone copies whole. */
function isFieldList({ code, kind }: Pick<MaterialBlock, "code" | "kind">): boolean {
  const lines = code.trim().split("\n");

  return (
    kind === "text" &&
    lines.length > 1 &&
    lines.length <= MOST_FIELDS &&
    lines.every((line) => FIELD.test(line))
  );
}

type Fence = { code: string; end: number; language: string; marked: LineRange[]; title: string };

function findClosing(lines: readonly string[], { fence, from }: { fence: string; from: number }) {
  for (let index = from; index < lines.length; index += 1) {
    if (isFenceEnd(lines[index] ?? "", fence)) {
      return index;
    }
  }

  return lines.length;
}

function unindent(line: string, indent: string): string {
  const depth = line.length - line.trimStart().length;
  return line.slice(Math.min(indent.length, depth));
}

function readFence(lines: readonly string[], index: number): Fence | null {
  const start = readFenceStart(lines[index] ?? "");

  if (!start) {
    return null;
  }

  const { fence, indent, info } = start;

  const close = findClosing(lines, { fence, from: index + 1 });
  const { language, marked = [], title = "" } = readFenceInfo(info);

  return {
    code: lines
      .slice(index + 1, close)
      .map((line) => unindent(line, indent))
      .join("\n"),
    end: close + 1,
    language: language ?? "",
    marked,
    title,
  };
}

const isShell = (language: string) =>
  SHELLS.has(language) || findLanguage(language)?.name === "Bash" || language === "console";

function findSaidFile(words: string): string {
  const line = words.trim().split("\n").at(-1) ?? "";

  const [said = "", another] = [...line.matchAll(IN_BACKTICKS)]
    .map(({ groups }) => groups?.said ?? "")
    .filter((name) => SAID_FILE.test(name));

  return line.endsWith(":") && !another ? said : "";
}

type Before = { kind: BlockKind | null; words: string };

const withoutComments = (code: string) =>
  toCodeLines(code).filter((line) => !line.trimStart().startsWith("#"));

/** Whether it's what someone types in a terminal. */
export function isTyped(code: string): boolean {
  const lines = withoutComments(code);
  return lines.length > 0 && lines.every((line) => TYPED.test(line));
}

/** What a block fenced as a shell's holds: docs put settings and logs in one too. */
function readShell(code: string): BlockKind {
  const lines = withoutComments(code);

  if (lines.length === 0 || lines.some((line) => COMMAND.test(line))) {
    return "commands";
  }

  return lines.every((line) => SETTING.test(line)) ? "file" : "output";
}

function toKind(
  { code, language, name }: { code: string; language: string; name: string },
  before: Before,
): BlockKind {
  if (name) {
    return "file";
  }

  if (isShell(language)) {
    return readShell(code);
  }

  if (PLAIN.has(language) && isTyped(code)) {
    return "commands";
  }

  if (!PLAIN.has(language)) {
    return "file";
  }

  const lastLine = before.words.trim().split("\n").at(-1) ?? "";
  const isUnderCommands = before.kind === "commands" && before.words.trim() === "";
  return isUnderCommands || SAYS_OUTPUT.test(lastLine) ? "output" : "text";
}

/** Pages often name a file and not its language, which its name says. */
function toLanguage(language: string, name: string): string {
  return PLAIN.has(language)
    ? (EXTENSION.exec(name)?.groups?.extension?.toLowerCase() ?? language)
    : language;
}

type Found = Omit<MaterialBlock, "number">;

/** `$ npm test` over what it prints is a command and an output, and nobody types the `$`. */
function splitSession(block: Found): Found[] {
  const session = block.kind === "commands" ? readSession(block.code) : null;

  if (!session) {
    return [block];
  }

  const join = (part: keyof SessionPart) =>
    session
      .map((one) => one[part])
      .filter(Boolean)
      .join("\n");

  const output = join("output");

  return [
    { ...block, code: join("commands"), marked: [] },
    ...(output ? [{ ...block, code: output, kind: "output" as const, marked: [] }] : []),
  ];
}

type Heading = { depth: number; words: string };

function enterHeading(path: readonly Heading[], line: string): Heading[] | null {
  const { marks, words } = HEADING.exec(line)?.groups ?? {};

  return marks && words
    ? [...path.filter(({ depth }) => depth < marks.length), { depth: marks.length, words }]
    : null;
}

type Read = { block: Found } | { words: string };

function toBlocks(
  { code, language, marked, title }: Fence,
  { isOptional, ...before }: Before & { isOptional: boolean },
): Found[] {
  const file = title.replace(ASIDE, "");
  const titled = FILE_NAME.test(file) ? file : "";
  const guess = toKind({ code, language, name: titled }, before);
  const said = guess === "file" || guess === "text" ? findSaidFile(before.words) : "";
  const [first = ""] = code.split("\n");
  const commented = guess === "file" ? (COMMENTED_FILE.exec(first)?.groups?.file ?? "") : "";
  const name = titled || said || commented;
  const kind = name ? "file" : guess;

  return splitSession({
    code: kind === "text" ? unwrapProse(code) : code,
    isOptional,
    kind,
    language: toLanguage(language, name),
    marked,
    name,
  });
}

function toTable(rows: string[][], isOptional: boolean): Found {
  const code = rows.map((cells) => cells.join(" | ")).join("\n");
  return { code, isOptional, kind: "table", language: "", marked: [], name: "", rows };
}

function readPieces(text: string): Read[] {
  const lines = text.split(/\r?\n/u);
  const pieces: Read[] = [];
  let said: string[] = [];
  let path: Heading[] = [];
  let kind: BlockKind | null = null;
  let index = 0;

  const endWords = () => {
    const words = said.join("\n").trim();
    said = [];
    pieces.push(...(words ? [{ words }] : []));
  };

  while (index < lines.length) {
    const line = lines[index] ?? "";
    const fence = readFence(lines, index);
    const table = fence ? null : readMarkdownTable(lines, index);
    const isOptional = path.some((heading) => OPTIONAL.test(heading.words));

    if (table) {
      endWords();
      pieces.push({ block: toTable([table.table.header, ...table.table.rows], isOptional) });
      kind = "table";
      index = table.end;
    } else if (fence) {
      const found: Found[] = fence.code.trim()
        ? toBlocks(fence, { isOptional, kind, words: said.join("\n") })
        : [];

      if (found.some((block) => isFieldList(block))) {
        said.push(fence.code);
      } else {
        endWords();
        pieces.push(...found.map((block) => ({ block })));
      }

      kind = found.at(-1)?.kind ?? kind;
      index = fence.end;
    } else {
      path = enterHeading(path, line) ?? path;
      said.push(line);
      index += 1;
    }
  }

  endWords();
  return pieces;
}

/** What a lesson is written from: every block of its pages with a number of its own, in order. */
export function readMaterial(
  pages: readonly Pick<MaterialPage, "text" | "title" | "url">[],
): Material {
  const blocks: MaterialBlock[] = [];

  return {
    blocks,
    pages: pages.map(({ text, title, url }) => ({
      pieces: readPieces(text).map((piece): MaterialPiece => {
        if ("words" in piece) {
          return piece;
        }

        const number = blocks.length + 1;
        blocks.push({ ...piece.block, number });
        return { block: number };
      }),
      title,
      url,
    })),
  };
}
