import { type LineRange, findCodeFences } from "@zoonk/utils/code-fence";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import {
  type MarkdownTable,
  findMarkdownTables,
  readMarkdownTable,
} from "@zoonk/utils/markdown-table";
import { findLanguage } from "../../library/activities/programs/program-languages";
import { type CodeBlock, type ScreenOf } from "./draft-contract";

type CodeParts = Pick<ScreenOf<"code">, "blocks" | "fixes" | "text" | "why">;

/** Over what a terminal says and what to do then. */
const FIX_WORDS: Record<SupportedLocale, readonly [string, string]> = {
  de: ["Wenn da steht", "Mach das"],
  en: ["It says", "Do this"],
  es: ["Si dice", "Haz esto"],
  fr: ["S’il y a", "Faites ceci"],
  it: ["Se dice", "Fai così"],
  ja: ["表示", "すること"],
  ko: ["이렇게 나오면", "이렇게 하세요"],
  pl: ["Gdy widzisz", "Zrób to"],
  pt: ["Se aparecer", "Faça isto"],
  tr: ["Şunu derse", "Şunu yapın"],
};

const OUTPUT = "text";
const COMMANDS = "bash";
const OUTPUTS: ReadonlySet<string> = new Set(["text", "plaintext", "txt"]);
const SHORTEST_FENCE = 3;

/** Longer than any run of backticks inside, so code that has a fence of its own stays whole. */
function fence(info: string, code: string): string {
  const longest = Math.max(0, ...[...code.matchAll(/`+/gu)].map(([run]) => run.length));
  const marks = "`".repeat(Math.max(SHORTEST_FENCE, longest + 1));
  return `${marks}${info}\n${code.replace(/\n+$/u, "")}\n${marks}`;
}

const toRange = ({ from, to }: LineRange) => (from === to ? String(from) : `${from}-${to}`);

function writeFile({ code, language, marked, name }: Extract<CodeBlock, { type: "file" }>): string {
  const title = name.replaceAll('"', "").trim();

  const info = [
    language.trim(),
    title && `title="${title}"`,
    marked.length > 0 && `{${marked.map((range) => toRange(range)).join(",")}}`,
  ];

  return fence(info.filter(Boolean).join(" "), code);
}

function writeBlock(block: CodeBlock): string[] {
  return block.type === "file"
    ? [writeFile(block)]
    : [
        block.commands.trim() && fence(COMMANDS, block.commands),
        block.output.trim() && fence(OUTPUT, block.output),
      ].filter((part) => part !== "");
}

export const toLine = (text: string) => text.trim().replaceAll(/\s+/gu, " ");

const toCell = (text: string) => toLine(text).replaceAll("|", String.raw`\|`);

function writeFixes(fixes: CodeParts["fixes"], language: string): string {
  const [says, fix] = FIX_WORDS[isValidLocale(language) ? language : "en"];

  return [[says, fix], ["---", "---"], ...fixes.map((row) => [toCell(row.says), toCell(row.fix)])]
    .map((cells) => `| ${cells.join(" | ")} |`)
    .join("\n");
}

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

const isOutput = ({ language, title }: Fence) => !title && OUTPUTS.has(language ?? "");

const isTerminal = ({ language, title }: Fence) =>
  !title && findLanguage(language)?.name === "Bash";

function readBlocks(fences: readonly Fence[]): CodeBlock[] {
  const isNextTo = (index: number) => {
    const above = fences[index - 1];
    return above !== undefined && isTerminal(above);
  };

  return fences.flatMap((block, index): CodeBlock[] => {
    const id = String(index);

    if (isOutput(block)) {
      return isNextTo(index) ? [] : [{ commands: "", id, output: block.code, type: "terminal" }];
    }

    if (isTerminal(block)) {
      const under = fences[index + 1];
      const output = under && isOutput(under) ? under.code : "";
      return [{ commands: block.code, id, output, type: "terminal" }];
    }

    const { code, language, marked = [], title = "" } = block;
    return [{ code, id, language: language ?? "", marked, name: title, type: "file" }];
  });
}

const readFixes = ({ rows }: MarkdownTable) =>
  rows.map(([says = "", fix = ""], index) => ({ fix, id: String(index), says }));

/** The same parts back. Null for a text with no code in it. */
export function readCodeText(text: string): CodeParts | null {
  const lines = text.split(/\r?\n/u);
  const fences = findCodeFences(lines);
  const [first] = fences;
  const last = fences.at(-1);

  if (!first || !last) {
    return null;
  }

  const rest = lines.slice(last.end);
  const at = rest.findIndex((_, index) => readMarkdownTable(rest, index) !== null);
  const table = at === -1 ? null : readMarkdownTable(rest, at);

  return {
    blocks: readBlocks(fences),
    fixes: table ? readFixes(table.table) : [],
    text: lines.slice(0, first.start).join("\n").trim(),
    why: [...rest.slice(0, Math.max(at, 0)), ...rest.slice(table?.end ?? 0)].join("\n").trim(),
  };
}

const FIX_CELLS = 2;

/** Whether everything a text says has a place among those parts: words between blocks don't. */
export function hasOnlyCodeParts(text: string): boolean {
  const parts = readCodeText(text);
  const lines = text.split(/\r?\n/u);
  const fences = findCodeFences(lines);

  const isSplit = fences.some(({ start }, index) =>
    lines.slice(fences[index - 1]?.end ?? start, start).some((line) => line.trim()),
  );

  return (
    parts !== null &&
    !isSplit &&
    ![parts.text, parts.why].some((words) => words.includes("\n")) &&
    findMarkdownTables(text).every(({ header }) => header.length === FIX_CELLS)
  );
}
