/** What a typed question to the buddy asks for; the answer's first line names it. */
export const QUESTION_KINDS = [
  "why",
  "define",
  "difference",
  "confirm",
  "steps",
  "table",
  "codeExample",
  "remember",
  "onExam",
  "other",
] as const;

export type QuestionKind = (typeof QUESTION_KINDS)[number];

const KIND_LINE = /^\s*KIND:\s*(?<kind>[A-Za-z]+)[^\n]*(?:\n+|$)/u;

function isQuestionKind(value: string): value is QuestionKind {
  return QUESTION_KINDS.some((kind) => kind === value);
}

/** Splits the answer's `KIND:` line from its words; an answer without one keeps every word. */
export function readAnswerKind(text: string): { kind: QuestionKind | null; text: string } {
  const match = KIND_LINE.exec(text);

  if (!match) {
    return { kind: null, text };
  }

  const kind = match.groups?.kind ?? "";
  return { kind: isQuestionKind(kind) ? kind : "other", text: text.slice(match[0].length) };
}

const KIND_PREFIX = "KIND:";

/** Whether a stream's first words may still be a `KIND:` line, so they're held back for now. */
export function mayStartWithKind(text: string): boolean {
  const start = text.trimStart();
  return KIND_PREFIX.startsWith(start.slice(0, KIND_PREFIX.length));
}

/**
 * Every step's words, so the text before and after a proposal both reach the learner, without the
 * `KIND:` line a step starts with, and what the first one said the question asks for.
 */
export function joinStepTexts(steps: readonly { text: string }[]): {
  kind: QuestionKind | null;
  text: string;
} {
  const read = steps.map((step) => readAnswerKind(step.text));

  return {
    kind: read.find((step) => step.kind !== null)?.kind ?? null,
    text: read
      .map((step) => step.text.trim())
      .filter(Boolean)
      .join("\n\n"),
  };
}
