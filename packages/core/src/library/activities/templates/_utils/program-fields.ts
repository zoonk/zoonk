import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import { aimForItems } from "../../activity-schemas";
import { MAX_INPUT_LINES, MAX_INPUT_LINE_LENGTH } from "../../programs/program-input";
import { issue } from "./template-helpers";

const INPUT_LINES_TARGET = 4;
const INPUT_LINE_TARGET = 40;

export function lineCount(code: string): number {
  return code.split("\n").length;
}

export const inputSchema = z
  .array(aimForCharacters(z.string(), INPUT_LINE_TARGET))
  .describe(aimForItems(INPUT_LINES_TARGET))
  .optional();

export function inputIssues(input: readonly string[] = []) {
  return [
    input.some((line) => /[\r\n\0]/u.test(line)) &&
      issue("inconsistentFields", "fields.input", "Give each input line as its own item"),
    (input.length > MAX_INPUT_LINES || input.some((line) => line.length > MAX_INPUT_LINE_LENGTH)) &&
      issue(
        "inconsistentFields",
        "fields.input",
        `A run takes at most ${MAX_INPUT_LINES} input lines of ${MAX_INPUT_LINE_LENGTH} characters`,
      ),
  ].filter((item) => item !== false);
}

export const INPUT_RULES =
  "When the program reads what someone types, `input` holds the lines typed, in order, one item per line; leave it out when it reads nothing. Past the last line, input ends: Python's input() raises EOFError and JavaScript's prompt() returns null. Python's input() prints its prompt and then the line it read, as a terminal shows typing, so input(\"Name: \") reading Ana prints Name: Ana. JavaScript reads a line with prompt(), which prints nothing.";

function sameLine(first: string | undefined, second: string | undefined): boolean {
  return first?.trimEnd() === second?.trimEnd();
}

export function solutionIssues(fields: {
  starterCode: string;
  solution: string;
  editableLines: number[];
}) {
  const starter = fields.starterCode.split("\n");
  const solution = fields.solution.split("\n");
  const editable = new Set(fields.editableLines);

  const changesOtherLines =
    solution.length !== starter.length ||
    starter.some((line, index) => !editable.has(index + 1) && !sameLine(line, solution[index]));

  if (changesOtherLines) {
    return [
      issue(
        "inconsistentFields",
        "fields.solution",
        "The solution must be the starter code with only the editable lines changed",
      ),
    ];
  }

  return fields.editableLines.some((line) => !sameLine(starter[line - 1], solution[line - 1]))
    ? []
    : [
        issue(
          "missingInteraction",
          "fields.solution",
          "The starter code is already the solution; leave the learner a line to fix",
        ),
      ];
}
