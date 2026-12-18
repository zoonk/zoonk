import { type MockExport } from "@zoonk/core/exams/mocks/get-mock-export";
import { type ExportWords } from "./export-words";

type Question = MockExport["questions"][number];
type Answer = Question["yourAnswer"];

const LETTER_A = 65;

/** The penalty every question shares, so the file states it once; null when they differ or cost nothing. */
export function sharedPenalty(questions: readonly Question[]): number | null {
  const penalties = new Set(questions.map((question) => question.wrongPenalty));
  const [penalty] = penalties;

  return penalties.size === 1 && penalty !== undefined && penalty > 0 ? penalty : null;
}

/** One line, so a table cell or a list line holds it. */
export function oneLine(text: string): string {
  return text
    .replaceAll(/\s*\n\s*/gu, " ")
    .replaceAll("|", String.raw`\|`)
    .trim();
}

function answerText({
  answer,
  rightWrong,
  words,
}: {
  answer: Answer;
  rightWrong: boolean;
  words: ExportWords;
}): string {
  if (answer === null) {
    return "—";
  }

  return typeof answer === "boolean" ? words.answerKey(answer, rightWrong) : oneLine(answer);
}

function questionTitle({ question, words }: { question: Question; words: ExportWords }) {
  return [
    words.question(question.number),
    words.outcome[question.outcome],
    question.notSure ? words.columns.unsure : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function questionFacts({
  ownPenalty,
  question,
  textNumber,
  words,
}: {
  /** Whether questions differ in what a wrong answer costs, so each says its own. */
  ownPenalty: boolean;
  question: Question;
  textNumber: number | null;
  words: ExportWords;
}) {
  const lost = (question.points ?? 1) * question.wrongPenalty;

  return [
    question.section,
    question.subject,
    question.topic,
    question.part,
    question.points === null ? null : words.worth(question.points),
    ownPenalty && lost > 0 ? words.lose(lost) : null,
    words.seconds(question.seconds),
    textNumber === null ? null : words.text(textNumber),
  ]
    .filter(Boolean)
    .join(" · ");
}

function optionLines(options: string[] | null): string[] {
  return (options ?? []).map(
    (option, index) => `${String.fromCodePoint(LETTER_A + index)}) ${oneLine(option)}`,
  );
}

function sourceLine(source: Question["source"]): string | null {
  if (!source) {
    return null;
  }

  return [source.title, source.publisher, source.url].filter(Boolean).join(", ") || null;
}

/** A question to go over, in full: its text, both answers and why. */
export function writeQuestion({
  ownPenalty,
  question,
  rightWrong,
  textNumber,
  words,
}: {
  ownPenalty: boolean;
  question: Question;
  rightWrong: boolean;
  textNumber: number | null;
  words: ExportWords;
}): string[] {
  const answer = (value: Answer) => answerText({ answer: value, rightWrong, words });
  const source = sourceLine(question.source);

  return [
    `### ${questionTitle({ question, words })}`,
    "",
    questionFacts({ ownPenalty, question, textNumber, words }),
    ...(question.hasPicture ? ["", words.hasPicture] : []),
    ...(question.context ? ["", question.context.trim()] : []),
    "",
    question.question.trim(),
    ...(question.options?.length ? ["", ...optionLines(question.options)] : []),
    "",
    `- ${words.yourAnswer}: ${answer(question.yourAnswer)}`,
    `- ${words.rightAnswer}: ${answer(question.rightAnswer)}`,
    ...(question.explanation ? [`- ${words.explanation}: ${oneLine(question.explanation)}`] : []),
    ...(source ? [`- ${words.source}: ${source}`] : []),
    "",
  ];
}

/** A question answered right with no doubt: one line, so the file stays about the rest. */
export function writeRightLine({
  question,
  words,
}: {
  question: Question;
  words: ExportWords;
}): string {
  const facts = [question.subject, question.topic].filter(Boolean).join(" · ");
  return `- ${words.question(question.number)} · ${facts}: ${oneLine(question.question)}`;
}
