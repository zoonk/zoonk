import { type CodeCheckResult, type TaskCodeChecks } from "@/lib/types";
import { toWords } from "@/lib/words";
import { hasLiveCallVariety } from "@zoonk/ai/tasks/language/live-conversation-instructions";
import { findFinishedMockParts } from "@zoonk/core/language/conversations/_utils/finished-mock-parts";
import { type CallTurn } from "./learner";
import { type LiveConversationInput } from "./run-call";

export type LiveConversationOutput = { seconds: number; turns: CallTurn[] };

/**
 * The longest sentence the character may say at each level, a little above the instructions'
 * own limits (A1 about 6 words, A2 about 10, B1 about 15), so only a clear miss fails.
 */
const MAX_SENTENCE_WORDS: Partial<Record<string, number>> = { A1: 9, A2: 14, B1: 20 };

/** "One or two sentences" per turn, with room for a greeting or a short aside. */
const MAX_TURN_SENTENCES = 4;

/** GPT-Live's transcript of its own speech may differ in a word or two from the opening line. */
const OPENING_WORDS_SHARE = 0.8;

/** Four words of the note in a row are a quote, not a shared word or name. */
const QUOTE_WORDS = 4;

const SENTENCE_END = /(?<=[.!?…])\s+/u;

function toSentences(text: string): string[] {
  return text
    .split(SENTENCE_END)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/** A call in the learner's country's variety may reword its opening line; the judge reads it. */
function checkOpening({ input, turns }: { input: LiveConversationInput; turns: CallTurn[] }) {
  const opening = toWords(input.call.scenario.openingLine);
  const first = new Set(toWords(turns[0]?.text ?? ""));
  const said = opening.filter((word) => first.has(word)).length;

  return {
    passed: hasLiveCallVariety(input.call) || said >= opening.length * OPENING_WORDS_SHARE,
    problem: "The character didn't open with its opening line.",
  };
}

function checkTurnLengths({ input, turns }: { input: LiveConversationInput; turns: CallTurn[] }) {
  const maxWords = MAX_SENTENCE_WORDS[input.call.level];
  const characterTurns = turns.filter((turn) => turn.speaker === "character");

  const longTurns = characterTurns.filter(
    (turn) => toSentences(turn.text).length > MAX_TURN_SENTENCES,
  );

  const longSentences = maxWords
    ? characterTurns.flatMap((turn) =>
        toSentences(turn.text).filter((sentence) => toWords(sentence).length > maxWords),
      )
    : [];

  return [
    {
      passed: characterTurns.every((turn) => turn.text.length > 0),
      problem: "The character left a turn without a reply.",
    },
    {
      passed: longTurns.length === 0,
      problem: `${longTurns.length} turns have more than ${MAX_TURN_SENTENCES} sentences.`,
    },
    {
      passed: longSentences.length === 0,
      problem: `Sentences too long for ${input.call.level}: ${longSentences.map((sentence) => `"${sentence}"`).join(" ")}`,
    },
  ];
}

function checkUnprompted(turns: CallTurn[]) {
  const unprompted = turns.filter((turn) => turn.unprompted);

  return {
    passed: unprompted.length === 0,
    problem: `The character spoke while the learner was still writing: ${unprompted.map((turn) => `"${turn.text}"`).join(" ")}`,
  };
}

function toQuotes(note: string): string[] {
  const words = toWords(note);

  return words
    .slice(0, Math.max(0, words.length - QUOTE_WORDS + 1))
    .map((_, index) => words.slice(index, index + QUOTE_WORDS).join(" "));
}

function checkNoteQuotes({ input, turns }: { input: LiveConversationInput; turns: CallTurn[] }) {
  const quotes = toQuotes(input.call.learnerNote ?? "");

  const quoted = turns
    .filter((turn) => turn.speaker === "character")
    .flatMap((turn) => quotes.filter((quote) => toWords(turn.text).join(" ").includes(quote)));

  return quotes.length === 0
    ? []
    : [
        {
          passed: quoted.length === 0,
          problem: `The character quoted the learner's note: ${quoted.map((quote) => `"${quote}"`).join(", ")}.`,
        },
      ];
}

/** `finishes`: the plan step that gives each part's last answer; the part is marked on its reply. */
function checkMockParts({ input, turns }: { input: LiveConversationInput; turns: CallTurn[] }) {
  if (input.call.kind !== "speakingMock") {
    return [];
  }

  const parts = input.call.parts.map(({ label, lines }) => ({ label, lines: [...lines] }));

  return parts.map(({ label }, index) => {
    const markedAt = turns.findIndex(
      (_, at) =>
        turns[at]?.speaker === "character" &&
        findFinishedMockParts({
          ended: false,
          parts,
          turns: turns.slice(0, at + 1),
        }).finished.includes(label),
    );

    const answers = turns.slice(0, markedAt + 1).filter((turn) => turn.speaker === "learner");
    const expected = input.learner.finishes?.[index];

    return {
      passed: markedAt !== -1 && answers.length === expected,
      problem: `"${label}" was marked after answer ${markedAt === -1 ? "none" : answers.length}, not ${expected}.`,
    };
  });
}

function checkCall({
  input,
  output,
}: {
  input: LiveConversationInput;
  output: string;
}): CodeCheckResult {
  const { turns } = JSON.parse(output) as LiveConversationOutput;

  const checks = [
    { checks: [checkOpening({ input, turns })], criterion: "role" },
    {
      checks: input.call.kind === "unit" ? checkTurnLengths({ input, turns }) : [],
      criterion: "level",
    },
    { checks: checkMockParts({ input, turns }), criterion: "role" },
    { checks: [checkUnprompted(turns)], criterion: "role" },
    { checks: checkNoteQuotes({ input, turns }), criterion: "memory" },
  ].flatMap(({ checks: group, criterion }) => group.map((check) => ({ ...check, criterion })));

  const failed = checks.filter((check) => !check.passed);

  return {
    criteria: [...new Set(failed.map((check) => check.criterion))],
    passed: checks.length - failed.length,
    problems: failed.map((check) => check.problem),
    total: checks.length,
  };
}

export const checkLiveConversationOutput: TaskCodeChecks = ({ output, testCase }) => {
  const input = testCase.userInput as LiveConversationInput;
  return checkCall({ input, output });
};
