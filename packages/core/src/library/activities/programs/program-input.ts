import { z } from "zod";

const MAX_INPUT_LINES = 100;
const MAX_INPUT_LINE_LENGTH = 1000;

/** What a learner's run sends as the lines a program reads: no line holds a line break. */
export const programInputSchema = z
  .array(
    z
      .string()
      .max(MAX_INPUT_LINE_LENGTH)
      .refine((line) => !/[\r\n]/u.test(line), "Each input line is one line"),
  )
  .max(MAX_INPUT_LINES);

/**
 * Python reads the lines through `sys.stdin`, so `input()`, `sys.stdin.readline()` and `for line
 * in sys.stdin` all work, and `input()` past the last line raises EOFError. Each line it reads is
 * written to stdout as a terminal echoes what someone types, so `input("Name: ")` shows `Name: Ana`.
 * `feed(json)` sets the lines for the next run; `read_count()` is how many it has read.
 */
export const PYTHON_INPUT_SOURCE = `
import io as _zoonk_io
import json as _zoonk_json
import sys as _zoonk_sys

class _ZoonkInput(_zoonk_io.TextIOBase):
    def __init__(self, lines):
        self._lines = list(lines)
        self.read_count = 0

    def readable(self):
        return True

    def readline(self, size=-1):
        if self.read_count >= len(self._lines):
            return ""
        line = self._lines[self.read_count] + "\\n"
        self.read_count += 1
        _zoonk_sys.stdout.write(line)
        return line

    def read(self, size=-1):
        return "".join(iter(self.readline, ""))

def feed(text):
    _zoonk_sys.stdin = _ZoonkInput(_zoonk_json.loads(text))

def read_count():
    return getattr(_zoonk_sys.stdin, "read_count", 0)
`;

/**
 * JavaScript reads the lines with `prompt()`, which returns the next one, or null past the last
 * like a dismissed browser dialog, and prints nothing. `__zoonkFeed(lines)` sets the lines for the
 * next run; `__zoonkInput.read` is how many it has read.
 */
export const JAVASCRIPT_INPUT_SOURCE = `
const __zoonkInput = { lines: [], read: 0 };
globalThis.__zoonkFeed = (lines) => {
  __zoonkInput.lines = Array.isArray(lines) ? lines.map(String) : [];
  __zoonkInput.read = 0;
};
globalThis.prompt = () => (__zoonkInput.read < __zoonkInput.lines.length ? __zoonkInput.lines[__zoonkInput.read++] : null);
`;

const READ_CALLS = {
  javascript: /(?<![\w$.])prompt\s*\(/gu,
  python: /(?<![\w.])input\s*\(/gu,
} as const;

/**
 * How many input lines a traced line reads: each `input(` (Python) or `prompt(` (JavaScript) call
 * on it reads one. The checker rejects a trace where this differs from what the program read, so
 * clients can mark the lines read by each step from the code alone.
 */
function inputReadsOnLine(language: "javascript" | "python", text: string): number {
  return text.match(READ_CALLS[language])?.length ?? 0;
}

/** How many input lines the program has read once each trace step's line has run. */
export function inputReadByStep({
  code,
  language,
  trace,
}: {
  code: string;
  language: "javascript" | "python";
  trace: readonly { line: number }[];
}): number[] {
  const lines = code.split("\n");
  const reads = trace.map((step) => inputReadsOnLine(language, lines[step.line - 1] ?? ""));
  return reads.map((_, index) => reads.slice(0, index + 1).reduce((sum, read) => sum + read, 0));
}

/** The text a process reads on stdin: each line ends as if someone pressed Enter. */
export function stdinText(lines: readonly string[]): string {
  return lines.map((line) => `${line}\n`).join("");
}

export function sameInput(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((line, index) => line === second[index]);
}
