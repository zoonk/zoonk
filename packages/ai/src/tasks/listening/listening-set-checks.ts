import { findBareLatexText } from "@zoonk/utils/bare-latex";
import { mapJsonStrings } from "@zoonk/utils/json";
import { findMath } from "@zoonk/utils/math-spans";
import { countWords, replaceEmDashes } from "@zoonk/utils/string";
import { findPlaceholderText } from "@zoonk/utils/text-flaws";
import { decodeHtmlEntities } from "../_utils/html-entities";
import { countListeningVoices } from "../audio/listening-voices";
import { normalizeTypedAnswer } from "../grading/typed-answer-match";
import { findPlainTextProblems, stripProseEmphasis } from "../language/learner-text";
import { fitsTypedQuestion } from "./listening-answer-fit";
import {
  LISTENING_GENDERS,
  LISTENING_QUESTION_FORMATS,
  type ListeningQuestion,
  type ListeningQuestionFormat,
  type ListeningSet,
  type ListeningTurn,
  buildListeningSetSchema,
} from "./listening-set-schema";

/**
 * A script shorter than this is a sentence, not a recording; longer than this runs past the longest
 * exam recordings (a lecture of about six minutes at an exam's pace).
 */
const MIN_SCRIPT_WORDS = 40;
const MAX_SCRIPT_WORDS = 1000;
const MIN_ORDER_STEPS = 4;

const TITLE_ASIDES = /\[[^\]]*\]|\([^)]*\)/gu;
const TITLE_EMPHASIS = /[*_]+/gu;
const WRITTEN_NOTATION = /[`\\[\](){}~|<>#［］（）]/u;
const EMPHASIS_MARKS = /[*_]/u;

const SPACES = /\s+/gu;

export type ListeningSetRequest = {
  count: number;
  formats: readonly ListeningQuestionFormat[];
  optionCount: number | null;
  /** A question's `skill` is one of them, from 1. */
  skillCount: number;
};

function cleanLine(text: string): string {
  return replaceEmDashes(text).replaceAll(SPACES, " ").trim();
}

function cleanSpokenLine(text: string): string {
  const line = cleanLine(text);

  if (!EMPHASIS_MARKS.test(line) || WRITTEN_NOTATION.test(line) || findMath(line)) {
    return line;
  }

  return stripProseEmphasis(line);
}

/**
 * In a conversation, consecutive lines of one speaker are one turn: the voice reads them without a
 * pause between. A talk or a lecture (one speaker) keeps its paragraphs, so its transcript reads in
 * paragraphs and the recording pauses between them.
 */
function mergeTurns(turns: readonly ListeningTurn[]): ListeningTurn[] {
  if (new Set(turns.map((turn) => turn.speaker)).size <= 1) {
    return [...turns];
  }

  const merged: ListeningTurn[] = [];

  for (const turn of turns) {
    const last = merged.at(-1);

    if (last?.speaker === turn.speaker) {
      merged[merged.length - 1] = { ...last, text: `${last.text} ${turn.text}` };
    } else {
      merged.push(turn);
    }
  }

  return merged;
}

function getScriptText(turns: readonly ListeningTurn[]): string {
  return normalizeTypedAnswer(turns.map((turn) => turn.text).join(" "));
}

/** -1 when the script doesn't say it. */
function findEvidence(script: string, question: ListeningQuestion): number {
  const evidence = normalizeTypedAnswer(question.evidence);
  return evidence ? script.indexOf(evidence) : -1;
}

/** Questions whose evidence is heard first come first; ones not found keep their place at the end. */
function sortByEvidence(
  questions: readonly ListeningQuestion[],
  script: string,
): ListeningQuestion[] {
  const position = (question: ListeningQuestion) => {
    const found = findEvidence(script, question);
    return found === -1 ? Number.POSITIVE_INFINITY : found;
  };

  return questions.toSorted((a, b) => position(a) - position(b));
}

function getAnswerTexts(question: ListeningQuestion): string[] {
  if (question.format === "typed") {
    return [question.sampleAnswer, ...question.acceptedAnswers];
  }

  if (question.format === "multipleChoice") {
    return question.options.filter((option) => option.isCorrect).map((option) => option.text);
  }

  return [];
}

/**
 * The recording's title, or nothing when it says one of the answers ("The Hadley party" for a
 * surname to write): it shows with the player before any question is answered.
 */
function toTitle({
  questions,
  title,
}: {
  questions: readonly ListeningQuestion[];
  title: string;
}): string {
  const words = ` ${normalizeTypedAnswer(title)} `;

  const givesAway = questions
    .flatMap((question) => getAnswerTexts(question))
    .some((answer) => {
      const normalized = normalizeTypedAnswer(answer);
      return normalized.length > 0 && words.includes(` ${normalized} `);
    });

  return givesAway ? "" : title;
}

/** A skill number outside the list becomes the first skill, the one the set mainly tests. */
function toKnownSkill(skill: number, request: ListeningSetRequest): number {
  return skill >= 1 && skill <= request.skillCount ? skill : 1;
}

const questionsSchema = buildListeningSetSchema({
  accents: null,
  formats: LISTENING_QUESTION_FORMATS,
}).shape.questions;

export function repairListeningSet(set: ListeningSet, request: ListeningSetRequest): ListeningSet {
  const questions = questionsSchema.parse(mapJsonStrings(set.questions, decodeHtmlEntities));

  const turns = mergeTurns(
    set.turns
      .map((turn) => ({
        speaker: decodeHtmlEntities(turn.speaker).trim(),
        text: cleanSpokenLine(decodeHtmlEntities(turn.text)),
      }))
      .filter((turn) => turn.text.length > 0),
  );

  const speaking = new Set(turns.map((turn) => turn.speaker));
  const script = getScriptText(turns);

  return {
    questions: sortByEvidence(questions, script)
      .slice(0, request.count)
      .map((question) => ({ ...question, skill: toKnownSkill(question.skill, request) })),
    speakers: set.speakers
      .map((speaker) => ({ ...speaker, name: decodeHtmlEntities(speaker.name).trim() }))
      .filter((speaker) => speaking.has(speaker.name)),
    title: toTitle({
      questions,
      title: cleanLine(
        decodeHtmlEntities(set.title).replaceAll(TITLE_ASIDES, " ").replaceAll(TITLE_EMPHASIS, ""),
      ),
    }),
    turns,
  };
}

function countScriptWords(turns: readonly ListeningTurn[]): number {
  return turns.reduce((total, turn) => total + countWords(turn.text), 0);
}

function getQuestionText(question: ListeningQuestion): string {
  return question.format === "trueFalse" ? question.statement : question.question;
}

/** A typed answer is words the learner heard, so one of its accepted answers is in the script. */
function isAnswerHeard(script: string, question: ListeningQuestion): boolean {
  if (question.format !== "typed") {
    return true;
  }

  return [question.sampleAnswer, ...question.acceptedAnswers].some((answer) => {
    const normalized = normalizeTypedAnswer(answer);
    return normalized.length > 0 && script.includes(normalized);
  });
}

function hasFittingAnswer(question: ListeningQuestion): boolean {
  return (
    question.format !== "typed" ||
    question.acceptedAnswers.some((answer) => fitsTypedQuestion(answer, question))
  );
}

function findQuestionProblems(script: string, question: ListeningQuestion): string[] {
  const label = `"${getQuestionText(question).slice(0, 60)}"`;

  return [
    findEvidence(script, question) === -1 &&
      `${label}: its evidence isn't in the script word for word.`,
    !isAnswerHeard(script, question) &&
      `${label}: none of its accepted answers is said in the script.`,
    !hasFittingAnswer(question) &&
      `${label}: none of its accepted answers fits its word limit and gap.`,
  ].filter((problem) => typeof problem === "string");
}

/** Each speaker gets a voice of their gender; past that many, two would sound the same. */
function findSharedVoices(speakers: ListeningSet["speakers"]): string[] {
  return LISTENING_GENDERS.flatMap((gender) => {
    const count = speakers.filter((speaker) => speaker.gender === gender).length;
    const voices = countListeningVoices(gender);

    return count > voices
      ? [`Has ${count} ${gender} speakers; only ${voices} voices tell them apart.`]
      : [];
  });
}

function findSpokenNotation(text: string): string[] {
  const bare = findBareLatexText({ layout: "inline", text });

  if (bare.length > 0) {
    return bare;
  }

  return WRITTEN_NOTATION.test(text) || EMPHASIS_MARKS.test(text) || findMath(text) ? [text] : [];
}

/** Check the selected draft without asking for another. Core checks the rich question text. */
export function findListeningRenderProblems(set: ListeningSet): string[] {
  return findPlainTextProblems([
    set.title,
    set.speakers.map((speaker) => speaker.name),
    set.turns.map((turn) => turn.text),
    set.questions.flatMap((question) =>
      question.format === "typed" ? question.acceptedAnswers : [],
    ),
  ]);
}

function findScriptProblems(set: ListeningSet): string[] {
  const names = new Set(set.speakers.map((speaker) => speaker.name));
  const words = countScriptWords(set.turns);

  const strangers = new Set(
    set.turns.map((turn) => turn.speaker).filter((speaker) => !names.has(speaker)),
  );

  return [
    names.size !== set.speakers.length && "Two speakers have the same name.",
    ...findSharedVoices(set.speakers),
    strangers.size > 0 &&
      `Lines are said by people not in the speakers: ${[...strangers].join(", ")}.`,
    words < MIN_SCRIPT_WORDS && `The script has ${words} words; a recording needs at least 40.`,
    words > MAX_SCRIPT_WORDS && `The script has ${words} words; at most 1000.`,
    ...set.turns.flatMap((turn) => [
      ...findPlaceholderText(turn.text),
      ...findSpokenNotation(turn.text).map(
        (written) =>
          `A spoken line has written notation a voice can't say: "${written}". Write it as the words a speaker would say.`,
      ),
    ]),
  ].filter((problem) => typeof problem === "string");
}

/** Two questions answered by the same words test the same thing. */
function findRepeatedEvidence(questions: readonly ListeningQuestion[]): string[] {
  const evidence = questions.map((question) => normalizeTypedAnswer(question.evidence));
  const isRepeated = new Set(evidence).size !== evidence.length;
  return isRepeated ? ["Two questions have the same evidence."] : [];
}

/**
 * The task drafts again when there are any; the pipeline and the eval scorer read the same list.
 * Each question's own checks run in core.
 */
export function findListeningSetProblems(
  set: ListeningSet,
  request: ListeningSetRequest,
): string[] {
  const script = getScriptText(set.turns);
  const needsOrdering = request.formats.includes("order");

  const validOrdering = set.questions.filter(
    (question) =>
      question.format === "order" &&
      new Set(question.steps.map((step) => normalizeTypedAnswer(step))).size ===
        question.steps.length &&
      question.steps.length >= MIN_ORDER_STEPS,
  );

  const quick = set.questions.filter((question) => question.format === "multipleChoice");

  return [
    ...(needsOrdering && (quick.length !== 1 || validOrdering.length !== request.count - 1)
      ? ["Write one single-answer question and order questions with at least four distinct steps."]
      : []),
    ...findScriptProblems(set),
    ...(set.questions.length < request.count
      ? [`Wrote ${set.questions.length} questions instead of ${request.count}.`]
      : []),
    ...set.questions.flatMap((question) => findQuestionProblems(script, question)),
    ...findRepeatedEvidence(set.questions),
  ];
}
