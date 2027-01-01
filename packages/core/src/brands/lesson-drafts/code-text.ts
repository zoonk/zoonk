import { type LineRange, findCodeFences, isProgramOutput } from "@zoonk/utils/code-fence";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { type MarkdownTable, readMarkdownTables } from "@zoonk/utils/markdown-table";
import { findLanguage } from "../../library/activities/programs/program-languages";
import { PAGE_LESSON_LIMITS } from "../lessons/page-lesson-limits";
import { toLineRuns } from "../material/line-runs";
import { type CodeBlock, type ScreenOf } from "./draft-contract";

type CodeParts = Pick<ScreenOf<"code">, "blocks" | "fixes" | "text" | "why">;

/** Over what may come up instead and what to do then. */
const FIX_WORDS: Record<SupportedLocale, readonly [string, string]> = {
  de: ["Du siehst", "Mach das"],
  en: ["You see", "Do this"],
  es: ["Si ves", "Haz esto"],
  fr: ["Si vous voyez", "Faites ceci"],
  it: ["Se vedi", "Fai così"],
  ja: ["こうなったら", "すること"],
  ko: ["이렇게 나오면", "이렇게 하세요"],
  pl: ["Gdy widzisz", "Zrób to"],
  pt: ["Se aparecer", "Faça isto"],
  tr: ["Şunu görürseniz", "Şunu yapın"],
};

const OUTPUT = "text";
const COMMANDS = "bash";
const SHORTEST_FENCE = 3;

const dropBlankEnd = (code: string) => code.replace(/\n+$/u, "");

/** Longer than any run of backticks inside, so code that has a fence of its own stays whole. */
function fence(info: string, code: string): string {
  const longest = Math.max(0, ...[...code.matchAll(/`+/gu)].map(([run]) => run.length));
  const marks = "`".repeat(Math.max(SHORTEST_FENCE, longest + 1));
  return `${marks}${info}\n${dropBlankEnd(code)}\n${marks}`;
}

const toRange = ({ from, to }: LineRange) => (from === to ? String(from) : `${from}-${to}`);

function writeFile({ code, language, marked, name }: Extract<CodeBlock, { type: "file" }>): string {
  const title = name.replaceAll('"', "").trim();
  const runs = toLineRuns(marked, dropBlankEnd(code).split("\n").length);

  const info = [
    language.trim(),
    title && `title="${title}"`,
    runs.length > 0 && `{${runs.map((run) => toRange(run)).join(",")}}`,
  ];

  return fence(info.filter(Boolean).join(" "), code);
}

export const toLine = (text: string) => text.trim().replaceAll(/\s+/gu, " ");

const toCell = (text: string) => toLine(text).replaceAll("|", String.raw`\|`);

function writeTable(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return [header, header.map(() => "---"), ...rows]
    .map((cells) => `| ${cells.map((cell) => toCell(cell)).join(" | ")} |`)
    .join("\n");
}

function writeBlock(block: CodeBlock): string[] {
  switch (block.type) {
    case "file":
      return [writeFile(block)];
    case "table":
      return [
        writeTable(
          block.header,
          block.rows.map(({ cells }) => cells),
        ),
      ];
    case "terminal":
      return [
        block.commands.trim() && fence(COMMANDS, block.commands),
        block.output.trim() && fence(OUTPUT, block.output),
      ].filter((part) => part !== "");
    default:
      return block satisfies never;
  }
}

const writeFixes = (fixes: CodeParts["fixes"], language: string) =>
  writeTable(
    FIX_WORDS[isValidLocale(language) ? language : "en"],
    fixes.map(({ fix, says }) => [says, fix]),
  );

/** What to notice, the code or the terminal, what else may come out, and why: one text to play. */
export function writeCodeText({ blocks, fixes, text, why }: CodeParts, language: string): string {
  return [
    toLine(text),
    ...blocks.flatMap((block) => writeBlock(block)),
    fixes.length > 0 && writeFixes(fixes, language),
    toLine(why),
  ]
    .filter(Boolean)
    .join("\n\n");
}

type Fence = ReturnType<typeof findCodeFences>[number];
type Figure = { end: number; fence: Fence | null; start: number; table: MarkdownTable | null };

/** Its code and its tables, in the order they come. */
function listFigures(lines: readonly string[]): Figure[] {
  return [
    ...findCodeFences(lines).map((found) => ({ ...toSpan(found), fence: found, table: null })),
    ...readMarkdownTables(lines).map((found) => ({
      ...toSpan(found),
      fence: null,
      table: found.table,
    })),
  ].toSorted((one, other) => one.start - other.start);
}

const toSpan = ({ end, start }: { end: number; start: number }) => ({ end, start });

const isTerminal = ({ language, title }: Fence) =>
  !title && findLanguage(language)?.name === "Bash";

const toTable = ({ header, rows }: MarkdownTable, id: string): CodeBlock => ({
  header,
  id,
  rows: rows.map((cells, index) => ({ cells, id: String(index) })),
  type: "table",
});

function readBlocks(figures: readonly Figure[]): CodeBlock[] {
  return figures.flatMap(({ fence: block, table }, index): CodeBlock[] => {
    const id = String(index);
    const above = figures[index - 1]?.fence;
    const under = figures[index + 1]?.fence;

    if (table) {
      return [toTable(table, id)];
    }

    if (!block) {
      return [];
    }

    if (isProgramOutput(block)) {
      return above && isTerminal(above)
        ? []
        : [{ commands: "", id, output: block.code, type: "terminal" }];
    }

    if (isTerminal(block)) {
      const output = under && isProgramOutput(under) ? under.code : "";
      return [{ commands: block.code, id, output, type: "terminal" }];
    }

    const { code, language, marked = [], title = "" } = block;
    return [{ code, id, language: language ?? "", marked, name: title, type: "file" }];
  });
}

const FIX_HEADERS: ReadonlySet<string> = new Set(
  Object.values(FIX_WORDS).map((words) => words.join("|")),
);

/** What may go wrong is the last table, under its own two words, after something that can. */
function splitFixes(figures: readonly Figure[]): { fixes: Figure | null; shown: Figure[] } {
  const last = figures.at(-1);
  const isFixes = figures.length > 1 && FIX_HEADERS.has(last?.table?.header.join("|") ?? "");

  return isFixes && last
    ? { fixes: last, shown: figures.slice(0, -1) }
    : { fixes: null, shown: [...figures] };
}

const readFixes = (table: MarkdownTable | null | undefined) =>
  (table?.rows ?? []).map(([says = "", fix = ""], index) => ({ fix, id: String(index), says }));

/** The same parts back. Null for a text with no code and no table in it. */
export function readCodeText(text: string): CodeParts | null {
  const lines = text.split(/\r?\n/u);
  const { fixes, shown } = splitFixes(listFigures(lines));
  const [first] = shown;
  const last = shown.at(-1);

  return first && last
    ? {
        blocks: readBlocks(shown),
        fixes: readFixes(fixes?.table),
        text: lines.slice(0, first.start).join("\n").trim(),
        why: [
          ...lines.slice(last.end, fixes?.start ?? last.end),
          ...lines.slice(fixes?.end ?? last.end),
        ]
          .join("\n")
          .trim(),
      }
    : null;
}

/** Whether everything a text says has a place among those parts: words between blocks don't. */
export function hasOnlyCodeParts(text: string): boolean {
  const parts = readCodeText(text);
  const lines = text.split(/\r?\n/u);
  const figures = listFigures(lines);
  const { shown } = splitFixes(figures);

  const isSplit = shown.some(({ start }, index) =>
    lines.slice(shown[index - 1]?.end ?? start, start).some((line) => line.trim()),
  );

  return (
    parts !== null &&
    !isSplit &&
    ![parts.text, parts.why].some((words) => words.includes("\n")) &&
    figures.every(({ table }) => !table || table.header.length <= PAGE_LESSON_LIMITS.tableColumns)
  );
}
