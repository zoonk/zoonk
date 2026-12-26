import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { parseRichBlocks } from "@zoonk/learn/rich-text/rich-text-parser";

type Question = {
  context?: string | null;
  options?: readonly (string | { text: string })[] | null;
  question: string;
};

const MARKS: readonly (readonly [RegExp, string])[] = [
  [/\\(?:times|cdot)(?![a-z])/giu, " x "],
  [/\\div(?![a-z])/giu, " ÷ "],
  [/\\(?:left|right|,|;|!|quad)/gu, " "],
  [/[{}]|\\(?=[%$ ])/gu, ""],
];

/** The innermost one, whose top and bottom hold no braces of their own. */
const FRACTION =
  /(?<before>\d\s*)?\\[dt]?frac\s*\{(?<top>[^{}]*)\}\s*\{(?<bottom>[^{}]*)\}(?<after>\s*[\p{L}\d(])?/u;

/** A number, a letter or a word: what a fraction's line can stand beside with no doubt of where it ends. */
const ONE_TERM = /^(?:[\d.,]+(?:\\?%)?|\p{L}+)$/u;

const group = (words: string) => (ONE_TERM.test(words) ? words : `(${words})`);

/**
 * Each fraction on one line. Its line says what's above and what's below, so a top or a bottom of more than one
 * term is in brackets here: 2+4 over 3 is (2+4)/3, and 2+4/3 is another number. A whole number before one stays
 * apart from it, as in 2 1/4.
 */
function writeFractionLines(latex: string): string {
  const found = FRACTION.exec(latex);

  if (!found?.groups) {
    return latex;
  }

  const { after = "", before = "", bottom = "", top = "" } = found.groups;
  const line = `${group(top.trim())}/${group(bottom.trim())}`;

  const said = `${before.trimEnd()}${before && " "}${after ? `(${line})` : line}${after}`;
  return writeFractionLines(latex.replace(FRACTION, () => said));
}

/**
 * A formula as digits. The translator signs "1/4" as a fraction and "um quarto" as a bedroom, so it never
 * gets the words a screen reader would say.
 */
function writeFormula(latex: string): string {
  // Words and powers let go of their braces first, so a fraction that holds one can be read.
  const flat = latex
    .replaceAll(/\\(?:text|mathrm|operatorname)\s*\{(?<words>[^{}]*)\}/gu, "$<words>")
    .replaceAll(/\^\{(?<power>[^{}]*)\}/gu, (_, power: string) => `^${group(power.trim())}`);

  return MARKS.reduce((text, [from, to]) => text.replaceAll(from, to), writeFractionLines(flat))
    .replaceAll(/\s+/gu, " ")
    .trim();
}

function toPlain(text: string): string {
  return parseRichBlocks(text)
    .flatMap((block) => {
      if (block.kind === "paragraph") {
        return block.lines;
      }

      return block.kind === "list" ? block.items : [];
    })
    .map((line) =>
      line
        .map((segment) =>
          segment.kind === "math" || segment.kind === "displayMath"
            ? writeFormula(segment.text)
            : segment.text,
        )
        .join(""),
    )
    .join("\n");
}

function join(parts: readonly (string | null | undefined)[]): string | null {
  const said = parts.flatMap((part) => (part ? toPlain(part) || [] : []));
  return said.length > 0 ? said.join("\n") : null;
}

/** A question as it's asked, with its choices. */
export function readQuestionWords({ context, options, question }: Question): string | null {
  return join([
    context,
    question,
    ...(options ?? []).map((option) => (typeof option === "string" ? option : option.text)),
  ]);
}

/** What a step of a lesson says, from the lesson itself and never from the screen, where a child writes too. */
export function readStepWords(step: PlayableLibraryStep): string | null {
  if ("exercise" in step) {
    return null;
  }

  switch (step.kind) {
    case "check":
    case "typedAnswer":
      return readQuestionWords(step.content);
    case "explanation":
      return join([step.content.title, step.content.text]);
    case "hook":
      return step.content.variant === "text"
        ? join([step.content.text])
        : readQuestionWords(step.content);
    case "summary":
      return join(step.content.ideas.map(({ text }) => text));
    case "workedExample":
      return join([step.content.title, step.content.problem]);
    case "activity":
    case "spokenAnswer":
      return join([step.content.prompt]);
    default:
      return null;
  }
}
