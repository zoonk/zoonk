import { isWrittenInLatin } from "@zoonk/utils/languages";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { NO_SPACE_SCRIPT } from "@zoonk/utils/string";
import { type SpokenAnswerMatch, matchSpokenAnswer, withWords } from "../spoken-answer-match";

/** Real readings of a line that a transcriber got wrong still kept 79% of its letters or more. */
const MAX_LETTERS_HEARD = 2 / 3;
const MOST_WORDS = 0.5;
/** Transcribers do drop a word this short that was said, most of all the first ("Ho tempo"). */
const MAX_DROPPED_LETTERS = 2;
const HAS_DIGIT = /\p{N}/u;

function toLetters({ language, text }: { language: string; text: string }): string[] {
  const letters = inReadingScript({ language, script: "Latn", text })
    .normalize("NFC")
    .toLowerCase()
    .match(/\p{L}\p{M}*/gu);

  return letters ?? [];
}

/** How many of the line's letters were heard, in order: a word said with an accent keeps most. */
function shareOfLettersHeard({ expected, heard }: { expected: string[]; heard: string[] }): number {
  let previous = Array.from<number>({ length: heard.length + 1 }).fill(0);

  for (const letter of expected) {
    const row = [0];

    for (const [index, other] of heard.entries()) {
      row.push(
        letter === other
          ? (previous[index] ?? 0) + 1
          : Math.max(previous[index + 1] ?? 0, row[index] ?? 0),
      );
    }

    previous = row;
  }

  return expected.length === 0 ? 1 : (previous.at(-1) ?? 0) / expected.length;
}

/**
 * Whether spelling says how the text sounds: numbers, and Chinese or Japanese characters, are
 * written in ways that share no letters.
 */
function spellsItsSound(text: string): boolean {
  return !HAS_DIGIT.test(text) && !NO_SPACE_SCRIPT.test(text);
}

/**
 * What a transcript alone settles: words of the line weren't said, so there's no sound to judge.
 * Either words are missing and the rest is right, or, said from memory, it's another sentence, which
 * leaves every word of the line unsaid. Null when the recording has to decide, as for words that
 * came out close to the line's.
 */
export function findUnsaid({
  expected,
  fromMemory,
  heard,
  language,
}: {
  expected: string;
  fromMemory: boolean;
  heard: string;
  language: string;
}): SpokenAnswerMatch | null {
  const line = inReadingScript({ language, script: "Latn", text: expected });
  const said = inReadingScript({ language, script: "Latn", text: heard });

  if (
    !spellsItsSound(expected) ||
    !spellsItsSound(heard) ||
    isWrittenInLatin(line) !== isWrittenInLatin(said)
  ) {
    return null;
  }

  const match = matchSpokenAnswer({ expected, heard, language });
  const lettersOf = (text: string) => toLetters({ language, text });

  if (match.words.every((word) => word.status !== "different")) {
    const missesMore = match.words.some(
      ({ status, text }) => status === "missed" && lettersOf(text).length > MAX_DROPPED_LETTERS,
    );

    return missesMore ? match : null;
  }

  const lettersHeard = shareOfLettersHeard({
    expected: lettersOf(expected),
    heard: lettersOf(heard),
  });

  return fromMemory && match.score < MOST_WORDS && lettersHeard <= MAX_LETTERS_HEARD
    ? withWords(
        match.words.map(({ text }) => ({ heard: null, status: "missed", text })),
        match.normalizedHeard,
      )
    : null;
}
