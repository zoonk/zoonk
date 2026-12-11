/** The most input lines one run takes, and the longest line: a learner's server run is held to them. */
export const MAX_INPUT_LINES = 100;
export const MAX_INPUT_LINE_LENGTH = 1000;

/**
 * Python reads the lines through `sys.stdin`, a text stream holding them as typed, so `input()`,
 * `readline()`, `read(size)` and `for line in sys.stdin` behave as they do in a terminal, and
 * `input()` past the last line raises EOFError. What it reads is written to stdout as a terminal
 * echoes typing, so `input("Name: ")` shows `Name: Ana`. `feed(json)` sets the lines for the next
 * run; `read_count()` is how many whole lines it has read.
 */
export const PYTHON_INPUT_SOURCE = `
import io as _zoonk_io
import json as _zoonk_json
import sys as _zoonk_sys

class _ZoonkInput(_zoonk_io.StringIO):
    def _echo(self, text):
        _zoonk_sys.stdout.write(text)
        return text

    def read(self, size=-1):
        return self._echo(super().read(size))

    def readline(self, size=-1):
        return self._echo(super().readline(size))

    @property
    def read_count(self):
        return self.getvalue()[: self.tell()].count("\\n")

def feed(text):
    _zoonk_sys.stdin = _ZoonkInput("".join(line + "\\n" for line in _zoonk_json.loads(text)))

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

const STRINGS = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/gu;
const COMMENTS = { javascript: /\/\/.*$/u, python: /#.*$/u } as const;

/**
 * How many input lines a traced line reads: each `input(` (Python) or `prompt(` (JavaScript) call
 * on it reads one, outside its strings and comments. The checker rejects a trace where this differs
 * from what the program read, so clients can mark the lines read by each step from the code alone.
 */
function inputReadsOnLine(language: "javascript" | "python", text: string): number {
  const code = text.replaceAll(STRINGS, '""').replace(COMMENTS[language], "");
  return code.match(READ_CALLS[language])?.length ?? 0;
}

/**
 * How many input lines the program has read once each trace step's line has run. A call past the
 * last line reads nothing, such as `prompt()` returning null.
 */
export function inputReadByStep({
  code,
  input = [],
  language,
  trace,
}: {
  code: string;
  input?: readonly string[];
  language: "javascript" | "python";
  trace: readonly { line: number }[];
}): number[] {
  const lines = code.split("\n");
  const reads = trace.map((step) => inputReadsOnLine(language, lines[step.line - 1] ?? ""));

  return reads.map((_, index) =>
    Math.min(
      input.length,
      reads.slice(0, index + 1).reduce((sum, read) => sum + read, 0),
    ),
  );
}

/** The text a process reads on stdin: each line ends as if someone pressed Enter. */
export function stdinText(lines: readonly string[]): string {
  return lines.map((line) => `${line}\n`).join("");
}

export function sameInput(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((line, index) => line === second[index]);
}
