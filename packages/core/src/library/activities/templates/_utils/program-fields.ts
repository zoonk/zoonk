import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import { aimForItems } from "../../activity-schemas";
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

export function inputIssues(input: readonly string[] | undefined) {
  return (input ?? []).some((line) => /[\r\n]/u.test(line))
    ? [issue("inconsistentFields", "fields.input", "Give each input line as its own item")]
    : [];
}

export const INPUT_RULES =
  "When the program reads what someone types, `input` holds the lines typed, in order, one item per line; leave it out when it reads nothing. Past the last line, input ends: Python's input() raises EOFError and JavaScript's prompt() returns null. Python's input() prints its prompt and then the line it read, as a terminal shows typing, so input(\"Name: \") reading Ana prints Name: Ana. JavaScript reads a line with prompt(), which prints nothing.";
