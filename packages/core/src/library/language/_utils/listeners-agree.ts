import { type SpokenAnswerMatch, type SpokenWordResult } from "../spoken-answer-match";
import { countLetters, isSameSpelling, soundsNear, soundsSomethingLike } from "./heard-letters";
import { isMandarin } from "./mandarin";

/** Transcribers do drop a word this short that was said, most of all the first ("Ho tempo"). */
const MAX_DROPPED_LETTERS = 2;

/** `near`: only the recording can tell, since what was written for the word is so close to it. */
export type AgreedWord = SpokenWordResult & { near?: true };

type Read = { language: string; word: string; heard: readonly SpokenWordResult[] };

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

  const isLikeIt = heard.some(
    (said) => said.heard !== null && soundsSomethingLike({ heard: said.heard, language, word }),
  );

  return isLikeIt ? "unclear" : "unlike";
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

/** The words still flagged once the judge has heard the ones in doubt, each by itself where it can. */
export function withJudgment({
  agreed,
  judged,
}: {
  agreed: readonly AgreedWord[];
  judged: readonly SpokenWordResult[];
}): SpokenWordResult[] {
  const isSaid = (index: number) =>
    judged.length === agreed.length
      ? judged[index]?.status === "correct"
      : judged.every((word) => word.status === "correct");

  return agreed.map((word, index) => (word.near && isSaid(index) ? toSaid(word) : toResult(word)));
}

/** A word they agree wasn't said, or was another one, so nobody has to listen again. */
export function isSettledMiss(word: AgreedWord): boolean {
  return word.status !== "correct" && !word.near;
}

/** One listener alone can drop or rewrite words that were said. */
export function onlyFromOne(word: AgreedWord): AgreedWord {
  return word.status === "correct" ? word : { ...word, near: true };
}

export function toResult({ heard, status, text }: SpokenWordResult): SpokenWordResult {
  return { heard, status, text };
}

export function toSaid({ text }: { text: string }): SpokenWordResult {
  return { heard: null, status: "correct", text };
}
