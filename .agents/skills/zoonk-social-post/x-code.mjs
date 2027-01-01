/**
 * X shows no code formatting, so code in a post uses Unicode's monospace letters and digits.
 * Write the draft with Markdown backticks, inline or fenced, and this prints it ready to paste.
 * A draft over a length an engineering post allows prints nothing and fails.
 *
 *   node .agents/skills/zoonk-social-post/x-code.mjs <draft>           # for X
 *   node .agents/skills/zoonk-social-post/x-code.mjs --plain <draft>   # for Threads, code as typed
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const MAX_CHARACTERS = 400;
const MAX_TEXT = 280;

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

function formatCode(draft, format) {
  return draft.replaceAll(
    /```[a-z]*\n(?<block>[\s\S]*?)\n```|`(?<inline>[^`\n]+)`/gu,
    (_match, block, inline) => format(block ?? inline),
  );
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { plain: { default: false, type: "boolean" } },
});

const draft = readFileSync(positionals[0], "utf8").trim();
const plain = formatCode(draft, (code) => code);
const text = draft.replaceAll(/```[a-z]*\n[\s\S]*?\n```\n*/gu, "");
const lengths = [
  { length: [...text].length, max: MAX_TEXT, what: "characters without its code blocks" },
  { length: [...plain].length, max: MAX_CHARACTERS, what: "characters" },
];
const tooLong = lengths.find(({ length, max }) => length > max);

if (tooLong) {
  console.error(
    `This post has ${tooLong.length} ${tooLong.what} and the most is ${tooLong.max}. Take a sentence out, or move it to a picture: .agents/skills/zoonk-social-post/references/engineering-posts.md`,
  );
  process.exit(1);
}

console.log(values.plain ? plain : formatCode(draft, toMonospace));
