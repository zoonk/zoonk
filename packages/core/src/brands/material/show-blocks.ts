import { type CompanyLessonScreen } from "@zoonk/ai/tasks/brands/write-company-lesson";
import { type LineRange } from "@zoonk/utils/code-fence";
import { type CodeBlock } from "../lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "../lessons/page-lesson-limits";
import { type SaidIn, saysCode } from "./check-made-up";
import { markNewLines } from "./mark-new-lines";
import { GAP, type MaterialBlock } from "./material-contract";

type Shows = Extract<CompanyLessonScreen, { type: "code" }>["shows"][number];

export type KnownBlocks = {
  blocks: ReadonlyMap<number, MaterialBlock>;
  /** Files as the lessons before left them. */
  earlier: readonly MaterialBlock[];
  said: SaidIn;
};

const RANGE = /(?<from>\d+)(?:\s*-\s*(?<to>\d+))?/gu;

function readRanges(written: string, lineCount: number): LineRange[] {
  return [...written.matchAll(RANGE)]
    .map(({ groups }) => {
      const from = Math.max(1, Number(groups?.from));
      return { from, to: Math.min(lineCount, Number(groups?.to ?? from)) };
    })
    .filter(({ from, to }) => from <= to)
    .toSorted((one, other) => one.from - other.from);
}

/** `4-6,7` is one run, so nothing says that lines were left out between them. */
function joinRanges(ranges: readonly LineRange[]): LineRange[] {
  return ranges.reduce<LineRange[]>((joined, range) => {
    const last = joined.at(-1);

    if (last && range.from <= last.to + 1) {
      last.to = Math.max(last.to, range.to);
    } else {
      joined.push({ ...range });
    }

    return joined;
  }, []);
}

/** The lines named, copied from the block, and where each now is. */
function copyLines(code: string, written: string): { code: string; moveTo: Map<number, number> } {
  const lines = code.split("\n");
  const asked = joinRanges(readRanges(written, lines.length));
  const ranges = asked.length > 0 ? asked : [{ from: 1, to: lines.length }];
  const copied: string[] = [];
  const moveTo = new Map<number, number>();

  for (const [index, { from, to }] of ranges.entries()) {
    if (index > 0) {
      copied.push(GAP);
    }

    for (let line = from; line <= to; line += 1) {
      copied.push(lines[line - 1] ?? "");
      moveTo.set(line, copied.length);
    }
  }

  return { code: copied.join("\n"), moveTo };
}

const listLines = ({ from, to }: LineRange): number[] =>
  Array.from({ length: to - from + 1 }, (_, offset) => from + offset);

function moveRanges(
  ranges: readonly LineRange[],
  moveTo: ReadonlyMap<number, number>,
): LineRange[] {
  return joinRanges(
    ranges
      .flatMap((range) => listLines(range))
      .flatMap((line) => moveTo.get(line) ?? [])
      .map((line) => ({ from: line, to: line })),
  );
}

/** Some of a file someone has, between the marks that say there's more of it. */
const markAround = (code: string, marked: readonly LineRange[]) => ({
  code: [GAP, code, GAP].join("\n"),
  marked: marked.map(({ from, to }) => ({ from: from + 1, to: to + 1 })),
});

/**
 * People see the whole of it with the part a screen is about marked, and never copy half a function.
 * Only one too long for a screen is cut to that part.
 */
function toFile(shows: Shows, block: MaterialBlock, { earlier, said }: KnownBlocks): CodeBlock {
  const file = shows.file.trim();
  const name = block.name || (file && saysCode(said, file) ? file : "");
  const shared = { id: "", language: block.language, name, type: "file" } as const;
  const count = block.code.split("\n").length;
  const part = joinRanges(readRanges(shows.lines, count));
  const isPart = part.length > 0 && part.flatMap((range) => listLines(range)).length < count;
  const marked = readRanges(shows.marked, count);

  if (shows.isPart && count <= PAGE_LESSON_LIMITS.codeLines) {
    return { ...shared, ...markAround(block.code, isPart ? part : joinRanges(marked)) };
  }

  if (isPart && count <= PAGE_LESSON_LIMITS.codeLines) {
    return { ...shared, code: block.code, marked: part };
  }

  if (isPart) {
    const { code, moveTo } = copyLines(block.code, shows.lines);
    return { ...shared, code, marked: moveRanges(marked, moveTo) };
  }

  const before = earlier.find((other) => name && other.name === name);

  return {
    ...shared,
    code: block.code,
    // Which lines are new is a fact about two files, so nobody is asked.
    marked:
      before && before.number !== block.number
        ? markNewLines({ after: block.code, before: before.code })
        : joinRanges(marked),
  };
}

/** The rows named, under the table's own names. None for one too wide for any screen. */
function toTable({ rows = [] }: MaterialBlock, written: string): CodeBlock[] {
  const [header = [], ...body] = rows;
  const asked = new Set(readRanges(written, rows.length).flatMap((range) => listLines(range)));
  const picked = body.filter((_, index) => asked.has(index + 2));
  const { tableColumns, tableRows } = PAGE_LESSON_LIMITS;

  return header.length > tableColumns
    ? []
    : [
        {
          header,
          id: "",
          rows: (picked.length > 0 ? picked : body)
            .slice(0, tableRows)
            .map((cells, index) => ({ cells, id: String(index) })),
          type: "table",
        },
      ];
}

/** What a model named by number, copied from the material letter for letter. */
export function showBlocks(
  shows: readonly Shows[],
  { isFirst, ...known }: KnownBlocks & { isFirst: boolean },
): CodeBlock[] {
  const blocks: CodeBlock[] = [];

  for (const one of shows) {
    const block = known.blocks.get(one.code);
    const last = blocks.at(-1);

    if (block?.kind === "table") {
      blocks.push(...toTable(block, one.lines));
    } else if (block?.kind === "commands") {
      const { code } = copyLines(block.code, one.lines);
      // Someone copies them, so nothing marks where some were left out.
      const commands = code.replaceAll(`\n${GAP}\n`, "\n");
      blocks.push({ commands, id: "", output: "", type: "terminal" });
    } else if (block?.kind === "output" || block?.kind === "text") {
      const { code } = copyLines(block.code, one.lines);

      if (last?.type === "terminal" && last.output === "") {
        last.output = code;
      } else if (block.kind === "text" && !isFirst) {
        // Words to paste, such as a prompt, which have a button to copy them.
        blocks.push({ code, id: "", language: "", marked: [], name: "", type: "file" });
      } else {
        blocks.push({ commands: "", id: "", output: code, type: "terminal" });
      }
    } else if (block) {
      blocks.push(toFile(one, block, known));
    }
  }

  return blocks.map((block, index) => ({ ...block, id: String(index) }));
}
