import { normalizeString } from "@zoonk/utils/string";
import { type ConversationTurn } from "./conversation-transcript";

/** The privacy page promises a few of their phrases: this many distinct ones across the feedback. */
const MAX_LEARNER_QUOTES = 4;

const PUNCTUATION = /[^\p{L}\p{N}'\s]/gu;

export type MissedGoalNote = { better: string; label: string; said: string | null; why: string };

type CheckedFeedback = {
  improve: { said: string } | null;
  missedGoals: MissedGoalNote[];
  wentWell: string[];
};

type Kept = { labels: Set<string>; notes: MissedGoalNote[]; quotes: Set<string> };

function toWords(text: string): string {
  return normalizeString(text.replaceAll(PUNCTUATION, " "));
}

/** Word for word inside one learner line, whatever its case, accents or punctuation. */
function isLearnerExcerpt({ learnerLines, said }: { learnerLines: string[]; said: string }) {
  const words = toWords(said);
  return words !== "" && learnerLines.some((line) => ` ${line} `.includes(` ${words} `));
}

function keepNote({
  kept,
  learnerLines,
  missed,
  note,
}: {
  kept: Kept;
  learnerLines: string[];
  missed: Set<string>;
  note: MissedGoalNote;
}): Kept {
  if (!missed.has(note.label) || kept.labels.has(note.label)) {
    return kept;
  }

  const words =
    note.said && isLearnerExcerpt({ learnerLines, said: note.said }) ? toWords(note.said) : null;

  const fits = words !== null && (kept.quotes.has(words) || kept.quotes.size < MAX_LEARNER_QUOTES);

  return {
    labels: new Set([...kept.labels, note.label]),
    notes: [...kept.notes, { ...note, said: fits ? note.said : null }],
    quotes: fits ? new Set([...kept.quotes, words]) : kept.quotes,
  };
}

/**
 * Keeps one note per goal the learner missed, and a note's `said` only when it's the learner's
 * own words from one line, within the quote budget. The fix's and "went well" phrases show on
 * the result, so they're never dropped: a note gives up its quote first.
 */
export function checkMissedGoalNotes<TFeedback extends CheckedFeedback>({
  feedback,
  objectives,
  objectivesMet,
  turns,
}: {
  feedback: TFeedback;
  objectives: readonly string[];
  objectivesMet: readonly string[];
  turns: readonly ConversationTurn[];
}): TFeedback {
  const met = new Set(objectivesMet);
  const missed = new Set(objectives.filter((label) => !met.has(label)));

  const learnerLines = turns
    .filter((turn) => turn.speaker === "learner")
    .map((turn) => toWords(turn.text));

  const shown = [feedback.improve?.said ?? "", ...feedback.wentWell].map((text) => toWords(text));

  const kept = feedback.missedGoals.reduce<Kept>(
    (state, note) => keepNote({ kept: state, learnerLines, missed, note }),
    { labels: new Set(), notes: [], quotes: new Set(shown.filter(Boolean)) },
  );

  return { ...feedback, missedGoals: kept.notes };
}
