import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { getBaseLanguage, isWrittenInLatin } from "@zoonk/utils/languages";
import { NO_SPACE_SCRIPT } from "@zoonk/utils/string";
import { type SpokenAnswerMatch, matchSpokenAnswer, saysEveryWord } from "../spoken-answer-match";
import { isSameSpelling } from "./heard-letters";
import { isMandarin } from "./mandarin";
import { type SoundOfSpeech } from "./sound-of-speech";

const HAS_DIGIT = /\p{N}/u;

function inHiragana(text: string): string {
  const katakanaOffset = 0x60;

  return text.replaceAll(/[ァ-ヶ]/gu, (char) => {
    const point = char.codePointAt(0);
    return point === undefined ? char : String.fromCodePoint(point - katakanaOffset);
  });
}

function toKey(text: string, language: string): string {
  const base = getBaseLanguage(language);
  const words = normalizeTypedAnswer(text, base);
  return base === "ja" ? inHiragana(words).replaceAll(" ", "") : words;
}

type Line = { expected: string; language: string; romanization?: string | null };

export async function needsSurnameCheck({
  expected,
  language,
  romanization,
}: Line): Promise<boolean> {
  if (!romanization || !isMandarin(language)) {
    return false;
  }

  const { hasSurnameReading } = await import("./mandarin-reading");
  return hasSurnameReading(expected, romanization);
}

type Compared = { expected: string; heard: string; match: SpokenAnswerMatch };

/** Compared by sound, the words are the line's as they're romanized. */
function compareSounds({ expected, heard }: { expected: string; heard: string }): Compared {
  const match = matchSpokenAnswer({ expected, heard, language: "und" });
  const isSame = isSameSpelling({ language: "und", one: expected, other: heard });
  return { expected, heard, match: isSame ? allSaid(match) : match };
}

export function allSaid(match: SpokenAnswerMatch): SpokenAnswerMatch {
  return {
    ...match,
    isCorrect: true,
    score: 1,
    words: match.words.map(({ text }) => ({ heard: null, status: "correct", text })),
  };
}

/**
 * A transcript against the line, by spelling where spelling says how a language sounds and by sound
 * where the same words are written in several ways: Chinese, Japanese and any script the
 * transcriber didn't write in. Null when only the recording can tell, as for a number.
 */
export async function compareTranscript({
  expected,
  heard,
  language,
  romanization,
  sounds,
}: Line & { heard: string; sounds: SoundOfSpeech }): Promise<Compared | null> {
  const match = matchSpokenAnswer({ expected, heard, language });
  const spelled = { expected, heard, match };

  if (saysEveryWord(match)) {
    return spelled;
  }

  if (isMandarin(language)) {
    const { mandarinReading, syllablesOf } = await import("./mandarin-reading");
    const reading = mandarinReading({ expected, heard, romanization });

    if (reading === "listen") {
      return null;
    }

    return reading === "equivalent"
      ? { ...spelled, match: allSaid(match) }
      : compareSounds({
          expected: syllablesOf(expected),
          heard: isWrittenInLatin(heard) ? heard : syllablesOf(heard),
        });
  }

  const key = toKey(expected, language);

  if (key && key === toKey(heard, language)) {
    return { ...spelled, match: allSaid(match) };
  }

  if (HAS_DIGIT.test(expected) || HAS_DIGIT.test(heard)) {
    return null;
  }

  const isUnspaced = NO_SPACE_SCRIPT.test(expected) || NO_SPACE_SCRIPT.test(heard);

  // A language of two scripts is compared in one of them, so another script is one it isn't in.
  const isOtherScript =
    Boolean(romanization) && isWrittenInLatin(expected) !== isWrittenInLatin(heard);

  if (!isUnspaced && !isOtherScript) {
    return spelled;
  }

  const sound = isWrittenInLatin(heard) ? heard : await sounds.read(heard);
  return romanization && sound ? compareSounds({ expected: romanization, heard: sound }) : null;
}

const TWO_PHRASES = /^(?<first>[^,、،，]+)[,、،，]\s*(?<second>[^,、،，]+)$/u;

function flipPhrases(text: string): string | null {
  const { first, second } = TWO_PHRASES.exec(text.trim())?.groups ?? {};
  return first && second ? `${second}, ${first}` : null;
}

/**
 * "Hello, Marko" says every word of "Marko, hello". So does "turn right, turn left" of "turn left,
 * turn right", so what it means decides whether the other order is the line.
 */
export function flipLine({ expected, romanization, ...line }: Line): Line | null {
  const flipped = flipPhrases(expected);

  return flipped
    ? { ...line, expected: flipped, romanization: romanization && flipPhrases(romanization) }
    : null;
}
