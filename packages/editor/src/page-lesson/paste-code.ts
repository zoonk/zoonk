import { readCodeText } from "@zoonk/core/brands/lesson-drafts/code-text";
import { type CodeBlock } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { removeCodeFences } from "@zoonk/utils/code-fence";
import { findMarkdownTables } from "@zoonk/utils/markdown-table";
import { newTerminal } from "./new-screen";

const PROMPT = "$ ";

const isCommand = (line = "") => line.startsWith(PROMPT);

const withNewId = (block: CodeBlock): CodeBlock => ({ ...block, id: newTerminal().id });

/** What a terminal had on screen: each command after its `$`, and what it printed. */
function readSession(text: string): CodeBlock[] | null {
  const lines = text.trim().split(/\r?\n/u);

  if (!isCommand(lines[0])) {
    return null;
  }

  const starts = lines.flatMap((line, index) =>
    isCommand(line) && !isCommand(lines[index - 1]) ? [index] : [],
  );

  return starts.map((start, index) => {
    const part = lines.slice(start, starts[index + 1]);
    const at = part.findIndex((line) => !isCommand(line));
    const [commands, output] = at === -1 ? [part, []] : [part.slice(0, at), part.slice(at)];

    return {
      ...newTerminal(),
      commands: commands.map((line) => line.slice(PROMPT.length)).join("\n"),
      output: output.join("\n").trim(),
      type: "terminal",
    };
  });
}

/**
 * Pasted code that says what it is: fenced as docs write it, with its name and marks, or copied from
 * a terminal. Null for any other, which is only what the field holds.
 */
export function readPastedCode(text: string): CodeBlock[] | null {
  // A README has fences between its words, and it's a file of its own.
  const fenced = removeCodeFences(text).trim() === "" ? readCodeText(text) : null;
  return fenced?.blocks.map((block) => withNewId(block)) ?? readSession(text);
}

const CELL_BREAK = "\t";

/** A table as a page writes it in Markdown, or copied from a sheet. Null for anything else. */
export function readPastedTable(text: string): { header: string[]; rows: string[][] } | null {
  const [found] = findMarkdownTables(text);

  if (found) {
    return { header: found.header, rows: found.rows };
  }

  const [header, ...rows] = text
    .trim()
    .split(/\r?\n/u)
    .map((line) => line.split(CELL_BREAK).map((cell) => cell.trim()));

  return header && header.length > 1 && rows.length > 0 ? { header, rows } : null;
}

/** How a fence names the language of a file called this. Blank for one it can't tell. */
export function languageOf(name: string): string {
  const extension = /\.(?<extension>[\w+-]+)$/u.exec(name.trim())?.groups?.extension ?? "";
  return extension.toLowerCase();
}
