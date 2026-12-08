import { getOtherScript, inReadingScript } from "@zoonk/utils/reading-script";
import { splitEdgePunctuation } from "@zoonk/utils/string";
import {
  type SpokenWordResult,
  isSentenceToSay,
  matchSpokenAnswer,
} from "../../library/language/spoken-answer-match";
import { normalizeWordKey } from "../../player/contracts/build-word-bank-options";

export type SentencePiece = { text: string; focus: boolean };

export type GradedSentencePiece = {
  text: string;
  status: SpokenWordResult["status"] | null;
  heard: string | null;
};

type FocusInput = { language: string; word: string };

function isFocus({ language, text, word }: FocusInput & { text: string }): boolean {
  const script = getOtherScript(language);
  const foldedText = inReadingScript({ language, script, text });
  const foldedWord = inReadingScript({ language, script, text: word });
  const bothInStoredScript = foldedText !== text && foldedWord !== word;

  return (
    normalizeWordKey({ language, word: bothInStoredScript ? text : foldedText }) ===
    normalizeWordKey({ language, word: bothInStoredScript ? word : foldedWord })
  );
}

function splitPart({ language, part, word }: FocusInput & { part: string }): SentencePiece[] {
  const { after, before, word: core } = splitEdgePunctuation(part);

  if (!core || !isFocus({ language, text: core, word })) {
    return [{ focus: false, text: part }];
  }

  return [
    { focus: false, text: before },
    { focus: true, text: core },
    { focus: false, text: after },
  ];
}

function joinPlainPieces(pieces: readonly SentencePiece[]): SentencePiece[] {
  const joined: SentencePiece[] = [];

  for (const piece of pieces) {
    const last = joined.at(-1);

    if (last && !last.focus && !piece.focus) {
      joined[joined.length - 1] = { focus: false, text: last.text + piece.text };
    } else if (piece.text) {
      joined.push(piece);
    }
  }

  return joined;
}

/**
 * The sentence split around every occurrence of the review's word, so each client marks the same
 * text. Null when the sentence doesn't hold the word or isn't a sentence to say.
 */
export function toSentencePieces({
  language,
  sentence,
  word,
}: FocusInput & { sentence: string }): SentencePiece[] | null {
  const pieces = joinPlainPieces(
    sentence.split(/(?<space>\s+)/u).flatMap((part) => splitPart({ language, part, word })),
  );

  const holdsWord = pieces.some((piece) => piece.focus);

  return holdsWord && isSentenceToSay(sentence) ? pieces : null;
}

/**
 * Marks each occurrence of the word with how it was heard. A focus word the grader returned no
 * result for counts as said right, like a word the judge skipped.
 */
export function gradeSentencePieces({
  language,
  pieces,
  word,
  words,
}: FocusInput & { pieces: readonly SentencePiece[]; words: readonly SpokenWordResult[] }): {
  isCorrect: boolean;
  pieces: GradedSentencePiece[];
  score: number;
} {
  const results = words.filter((result) => isFocus({ language, text: result.text, word }));
  const focusIndexes = pieces.flatMap((piece, index) => (piece.focus ? [index] : []));

  const graded = pieces.map((piece, index): GradedSentencePiece => {
    if (!piece.focus) {
      return { heard: null, status: null, text: piece.text };
    }

    const result = results[focusIndexes.indexOf(index)];

    return result?.status === "different" || result?.status === "missed"
      ? { heard: result.heard, status: result.status, text: piece.text }
      : { heard: null, status: "correct", text: piece.text };
  });

  const focus = graded.filter((piece) => piece.status !== null);
  const right = focus.filter((piece) => piece.status === "correct").length;

  return {
    isCorrect: right === focus.length,
    pieces: graded,
    score: focus.length === 0 ? 1 : right / focus.length,
  };
}

/**
 * Whether the take held the review's word and none of the sentence around it. The transcript
 * decides it, since the judge counts a word it skipped as said right; a transcript with none of the
 * sentence's words is left to the judge.
 */
export function saidOnlyTheWord({
  language,
  sentence,
  transcript,
  word,
}: FocusInput & { sentence: string; transcript: string }): boolean {
  const { words } = matchSpokenAnswer({ expected: sentence, heard: transcript, language });
  const focus = words.filter((result) => isFocus({ language, text: result.text, word }));
  const others = words.filter((result) => !isFocus({ language, text: result.text, word }));

  return (
    focus.some((result) => result.status !== "missed") &&
    others.length > 0 &&
    others.every((result) => result.status === "missed")
  );
}
