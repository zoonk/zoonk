/**
 * X shows no code formatting, so code in a post uses Unicode's monospace letters and digits.
 * Write the draft with Markdown backticks, inline or fenced, and this prints it ready to paste:
 *
 *   node .agents/skills/zoonk-social-post/x-code.mjs <draft>
 */
import { readFileSync } from "node:fs";

const RANGES = [
  { first: "A", last: "Z", monospace: 0x1d670 },
  { first: "a", last: "z", monospace: 0x1d68a },
  { first: "0", last: "9", monospace: 0x1d7f6 },
];

function toMonospace(code) {
  return code.replaceAll(/[A-Za-z0-9]/gu, (letter) => {
    const { first, monospace } = RANGES.find(
      (range) => letter >= range.first && letter <= range.last,
    );
    return String.fromCodePoint(monospace + letter.codePointAt(0) - first.codePointAt(0));
  });
}

const draft = readFileSync(process.argv[2], "utf8");

process.stdout.write(
  draft.replaceAll(
    /```[a-z]*\n(?<block>[\s\S]*?)\n```|`(?<inline>[^`\n]+)`/gu,
    (_match, block, inline) => toMonospace(block ?? inline),
  ),
);
