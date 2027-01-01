import { PAGE_LESSON_LIMITS, countCharacters } from "../lessons/page-lesson-limits";
import { type ScreenOf } from "./draft-contract";
import { type Found, wordsProblem } from "./draft-problem";

type Block = ScreenOf<"code">["blocks"][number];

const countLines = (code: string) => code.trim().split("\n").length;

function tableProblems({ header, id, rows }: Extract<Block, { type: "table" }>): Found[] {
  const field = `blocks.${id}`;
  const { line, tableColumns, tableRows } = PAGE_LESSON_LIMITS;
  const cells = [header, ...rows.map((row) => row.cells)].flat();

  if (rows.length === 0 || header.every((name) => !name.trim())) {
    return [{ code: "fillIn", field }];
  }

  return header.length > tableColumns ||
    rows.length > tableRows ||
    cells.some((cell) => countCharacters(cell) > line)
    ? [{ code: "tooLong", field }]
    : [];
}

function blockProblems(block: Block): Found[] {
  if (block.type === "table") {
    return tableProblems(block);
  }

  const code = block.type === "file" ? block.code : `${block.commands}\n${block.output}`;

  if (code.trim() === "") {
    return [{ code: "fillIn", field: `blocks.${block.id}` }];
  }

  return countLines(code) > PAGE_LESSON_LIMITS.codeLines
    ? [{ code: "tooLong", field: `blocks.${block.id}` }]
    : [];
}

/** What a screen of code, commands or tables still lacks. */
export function codeProblems({ blocks, fixes, text, why }: ScreenOf<"code">): Found[] {
  return [
    ...wordsProblem("text", text, PAGE_LESSON_LIMITS.line),
    ...(blocks.length === 0 ? [{ code: "fillIn" as const, field: "blocks" }] : []),
    ...blocks.flatMap((block) => blockProblems(block)),
    ...(fixes.length > PAGE_LESSON_LIMITS.fixes
      ? [{ code: "tooLong" as const, field: "fixes" }]
      : []),
    ...fixes.flatMap(({ fix, id, says }) => [
      ...wordsProblem(`fixes.${id}.says`, says, PAGE_LESSON_LIMITS.line),
      ...wordsProblem(`fixes.${id}.fix`, fix, PAGE_LESSON_LIMITS.line),
    ]),
    ...(why.trim() === "" ? [] : wordsProblem("why", why, PAGE_LESSON_LIMITS.why)),
  ];
}
