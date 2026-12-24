import { SPEAKING_MOCK_CLOSING } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import { normalizeString } from "@zoonk/utils/string";
import { type ConversationTurn } from "../../../live-calls/conversation-turn-contract";

export type MockPart = { label: string; lines: string[] };

/** The examiner adds a "Thank you." or changes a word, so most of a line's words are enough. */
const SAME_LINE_SHARE = 0.7;

const APOSTROPHE = /['’]/gu;
const WORD = /[\p{L}\p{N}]+/gu;

type ScriptLine = { last: boolean; part: number; words: ReadonlySet<string> };
type SaidLine = { at: number; line: ScriptLine };
type Heard = { pending: string; said: SaidLine[] };

function toWords(text: string): Set<string> {
  return new Set(normalizeString(text).replaceAll(APOSTROPHE, "").match(WORD));
}

/** The closing comes after the last part, as a part of its own. */
function toScript(parts: readonly MockPart[]): ScriptLine[] {
  return [...parts, { lines: [SPEAKING_MOCK_CLOSING] }].flatMap(({ lines }, part) =>
    lines.map((text, index) => ({ last: index === lines.length - 1, part, words: toWords(text) })),
  );
}

/** The line that shares the most words, so a question isn't taken for a shorter one inside it. */
function findLine(script: readonly ScriptLine[], text: string): ScriptLine | undefined {
  const said = toWords(text);

  return script
    .map((line) => ({ line, shared: [...line.words].filter((word) => said.has(word)).length }))
    .filter(({ line, shared }) => shared > 0 && shared / line.words.size >= SAME_LINE_SHARE)
    .toSorted((first, second) => second.shared - first.shared)[0]?.line;
}

/** A short "mm" splits a line in two, so words that match no line wait for the ones after them. */
function findSaidLines(script: readonly ScriptLine[], turns: readonly ConversationTurn[]) {
  return turns.reduce<Heard>(
    ({ pending, said }, { speaker, text }, at) => {
      if (speaker === "learner") {
        return { pending, said };
      }

      const joined = `${pending} ${text}`;
      const line = findLine(script, text) ?? findLine(script, joined);

      return line ? { pending: "", said: [...said, { at, line }] } : { pending: joined, said };
    },
    { pending: "", said: [] },
  ).said;
}

/**
 * The parts of a mock the learner got through, from what the examiner said: a slip or a short "mm"
 * never decides it, and a line nobody heard right is caught by the next one. A part is finished once
 * the examiner says a line of a later part. The last part has none, so it's finished when its last
 * line was answered and the examiner closed the test or the call is over (`ended`), which also
 * finishes a part whose last answer ended the call.
 */
export function findFinishedMockParts({
  ended,
  parts,
  turns,
}: {
  ended: boolean;
  parts: readonly MockPart[];
  turns: readonly ConversationTurn[];
}): { closed: boolean; finished: string[] } {
  const script = toScript(parts);
  const firstAnswer = turns.findIndex((turn) => turn.speaker === "learner");
  const lastAnswer = turns.findLastIndex((turn) => turn.speaker === "learner");

  const said = findSaidLines(script, turns);
  const answered = said.filter(({ at }) => firstAnswer !== -1 && at > firstAnswer);

  // "That's the end of Part 1" sounds like the closing, which only the last part can lead to.
  const lastPart = said.findIndex(({ line }) => line.part === parts.length - 1);

  const closed =
    lastPart !== -1 && said.slice(lastPart).some(({ line }) => line.part === parts.length);

  const isFinished = (part: number) => {
    const last = said.findLast(({ line }) => line.part === part && line.last);

    return (
      answered.some(({ line }) => line.part > part && line.part < parts.length) ||
      ((closed || ended) && last !== undefined && last.at < lastAnswer)
    );
  };

  return {
    closed,
    finished: parts.filter((_, part) => isFinished(part)).map(({ label }) => label),
  };
}
