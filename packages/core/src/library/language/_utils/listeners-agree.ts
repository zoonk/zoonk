import { type SpokenAnswerMatch, type SpokenWordResult } from "../spoken-answer-match";
import { countLetters, isSameSpelling, shareOfLetters, soundsNear } from "./heard-letters";
import { isMandarin } from "./mandarin";

/** Under this, a listener heard nothing like the word, whichever other word each one wrote. */
const SOMETHING_LIKE_IT = 0.4;
/** Transcribers do drop a word this short that was said, most of all the first ("Ho tempo"). */
const MAX_DROPPED_LETTERS = 2;

/** `near`: only the recording can tell, since what was written for the word is so close to it. */
export type AgreedWord = SpokenWordResult & { near?: true };

type Read = { language: string; word: string; heard: readonly SpokenWordResult[] };

function closeness({ heard, language, word }: Read): number {
  return Math.max(
    ...heard.map((said) =>
      said.heard === null ? 0 : shareOfLetters({ heard: said.heard, language, word }),
    ),
  );
}

function hearSameWord({ heard, language }: Read): boolean {
  const [first] = heard;

  return heard.every(
    (said) =>
      said.heard !== null &&
      first?.heard !== null &&
      first !== undefined &&
      isSameSpelling({ language, one: said.heard, other: first.heard }),
  );
}

type WordVerdict = "another" | "missed" | "near" | "said" | "unclear" | "unlike";

function readWord(read: Read): WordVerdict {
  const { heard, language, word } = read;

  if (heard.some((said) => said.status === "correct")) {
    return "said";
  }

  if (heard.every((said) => said.status === "missed")) {
    return "missed";
  }

  if (hearSameWord(read)) {
    // A Mandarin transcript writes the tones it heard, so one that's close is another syllable.
    const isNear =
      !isMandarin(language) &&
      heard.some(
        (said) => said.heard !== null && soundsNear({ heard: said.heard, language, word }),
      );

    return isNear ? "near" : "another";
  }

  return closeness(read) < SOMETHING_LIKE_IT ? "unlike" : "unclear";
}

/**
 * Each word of the line as all its listeners heard it. One of them hearing the word is enough: none
 * was told the line, so a person would have understood it too. Where they heard different things
 * that all sound like it, the doubt goes to the learner.
 */
export function agreeOnWords({
  language,
  matches,
}: {
  language: string;
  matches: readonly SpokenAnswerMatch[];
}): AgreedWord[] {
  const [first] = matches;

  if (!first) {
    return [];
  }

  const read = first.words.map((word, index) => {
    const heard = matches.flatMap(({ words }) => words[index] ?? []);
    const verdict = readWord({ heard, language, word: word.text });
    return { heard, text: word.text, verdict };
  });

  const has = (some: WordVerdict) => read.some(({ verdict }) => verdict === some);

  const unheard = read.filter(
    // Beside a word that's in doubt, what each listener wrote here can be part of that one.
    ({ verdict }) => verdict === "missed" || (verdict === "unlike" && !has("near")),
  );

  const isLeftOut =
    !has("unclear") &&
    unheard.reduce((total, { text }) => total + countLetters({ language, text }), 0) >
      MAX_DROPPED_LETTERS;

  return read.map((word): AgreedWord => {
    const { heard, text, verdict } = word;
    const said = heard.find((one) => one.heard !== null)?.heard ?? null;

    const isFlagged =
      verdict === "another" || verdict === "near" || (isLeftOut && unheard.includes(word));

    if (!isFlagged) {
      return { heard: null, status: "correct", text };
    }

    if (said === null) {
      return { heard: null, status: "missed", text };
    }

    return { heard: said, status: "different", text, ...(verdict === "near" && { near: true }) };
  });
}
