import {
  type WrittenScreen,
  type WrittenScreenKind,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";

type ScreenOf<KIND extends WrittenScreenKind> = Extract<WrittenScreen, { kind: KIND }>;

type Fields<SCREEN, EMPTY extends keyof SCREEN> = Omit<SCREEN, EMPTY | "kind" | "practiceGap"> &
  Partial<Pick<SCREEN, EMPTY>>;

type AnswerOption = ScreenOf<"check">["options"][number];

/* The lesson's prompts print a screen's fields in the order it holds them, so each builder keeps one order. */

export function answerOption({
  isCorrect,
  picture = null,
  reason,
  text,
}: Fields<AnswerOption, "picture">): AnswerOption {
  return { isCorrect, picture, reason, text };
}

export function hookText({
  image = null,
  text,
  visual = null,
}: Fields<ScreenOf<"hookText">, "image" | "visual">): ScreenOf<"hookText"> {
  return { image, kind: "hookText", text, visual };
}

export function hookGuess({
  image = null,
  options,
  question,
  reveal,
  visual = null,
}: Fields<ScreenOf<"hookGuess">, "image" | "visual">): ScreenOf<"hookGuess"> {
  return { image, kind: "hookGuess", options, question, reveal, visual };
}

export function explanation({
  everydayExample = null,
  explore = null,
  image = null,
  text,
  title,
  visual = null,
}: Fields<
  ScreenOf<"explanation">,
  "everydayExample" | "explore" | "image" | "visual"
>): ScreenOf<"explanation"> {
  return { everydayExample, explore, image, kind: "explanation", text, title, visual };
}

export function workedExample({
  image = null,
  problem,
  result,
  steps,
  title,
  visual = null,
}: Fields<ScreenOf<"workedExample">, "image" | "visual">): ScreenOf<"workedExample"> {
  return { image, kind: "workedExample", problem, result, steps, title, visual };
}

export function check({
  basis = null,
  context = null,
  image = null,
  options,
  question,
  standsAlone,
  visual = null,
}: Fields<ScreenOf<"check">, "basis" | "context" | "image" | "visual">): ScreenOf<"check"> {
  return { basis, context, image, kind: "check", options, question, standsAlone, visual };
}

export function mathCheck({
  basis = null,
  context,
  correctReason,
  image = null,
  math,
  question,
}: Fields<ScreenOf<"mathCheck">, "basis" | "image">): ScreenOf<"mathCheck"> {
  return { basis, context, correctReason, image, kind: "mathCheck", math, question };
}

export function typedAnswer({
  acceptedAnswers,
  basis = null,
  context = null,
  keyPoints,
  question,
  sampleAnswer,
  visual = null,
}: Fields<ScreenOf<"typedAnswer">, "basis" | "context" | "visual">): ScreenOf<"typedAnswer"> {
  return {
    acceptedAnswers,
    basis,
    context,
    keyPoints,
    kind: "typedAnswer",
    question,
    sampleAnswer,
    visual,
  };
}
