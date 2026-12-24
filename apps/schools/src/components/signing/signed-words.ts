import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { parseRichBlocks } from "@zoonk/learn/rich-text/rich-text-parser";

type Question = {
  context?: string | null;
  options?: readonly (string | { text: string })[] | null;
  question: string;
};

const MARKS: readonly (readonly [RegExp, string])[] = [
  [/\\[dt]?frac\s*\{(?<top>[^{}]*)\}\s*\{(?<bottom>[^{}]*)\}/gu, "$<top>/$<bottom>"],
  [/\\(?:times|cdot)(?![a-z])/giu, " x "],
  [/\\div(?![a-z])/giu, " ÷ "],
  [/\\(?:text|mathrm|operatorname)\s*\{(?<words>[^{}]*)\}/gu, "$<words>"],
  [/\\(?:left|right|,|;|!|quad)/gu, " "],
  [/[{}]|\\(?=[%$ ])/gu, ""],
];

/**
 * A formula as digits. The translator signs "1/4" as a fraction and "um quarto" as a bedroom, so it never
 * gets the words a screen reader would say.
 */
export function writeFormula(latex: string): string {
  return MARKS.reduce((text, [from, to]) => text.replaceAll(from, to), latex)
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
