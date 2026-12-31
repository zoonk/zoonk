import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type TimedWord } from "@zoonk/ai/tasks/language/azure-speech-transcript";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { trimPunctuation } from "@zoonk/utils/string";
import {
  MAX_SPOKEN_ANSWER_DURATION_MS,
  type SpokenAnswerGrade,
  type SpokenTakeClip,
} from "../spoken-answer-contract";
import { type SpokenWordResult } from "../spoken-answer-match";

type PracticeWord = SpokenAnswerGrade["wordsToPractice"][number];

const MIN_WORD_MS = 100;
const MAX_WORD_MS = 2000;

function uniqueWord(word: string | undefined, sentence: string[], other: string[]): word is string {
  return Boolean(
    word &&
    !word.includes(" ") &&
    !other.includes(word) &&
    sentence.indexOf(word) === sentence.lastIndexOf(word),
  );
}

/** Never put times in the saved grade. A cache hit has no evidence about the bytes in this request. */
export class TakeClips {
  private readonly clips = new Map<string, SpokenTakeClip>();

  locate({
    language,
    recognized,
    transcript,
    timings,
    words,
  }: {
    language: string;
    recognized: SpokenWordResult[];
    transcript: string;
    timings: TimedWord[];
    words: SpokenWordResult[];
  }) {
    if (timings.length !== words.length || recognized.length !== words.length) {
      return;
    }

    const normalize = (text: string) => normalizeTypedAnswer(text, getBaseLanguage(language));
    const spoken = timings.map((word) => normalize(word.text));
    const expected = words.map((word) => normalize(word.text));

    // Require a one-to-one reading of the entire sentence. A skipped or extra word can shift every later cut.
    if (
      spoken.join(" ") !== normalize(transcript) ||
      !recognized.every(
        (word, index) =>
          word.text === words[index]?.text &&
          word.status !== "missed" &&
          spoken[index] === normalize(word.heard ?? word.text),
      )
    ) {
      return;
    }

    for (const [index, timing] of timings.entries()) {
      const word = words[index];
      const heard = spoken[index];
      const target = expected[index];
      const duration = timing.endMs - timing.startMs;

      if (
        word?.status === "different" &&
        recognized[index]?.status === "different" &&
        uniqueWord(heard, spoken, expected) &&
        uniqueWord(target, expected, spoken) &&
        word.heard &&
        normalize(word.heard) === heard &&
        timing.endMs <= MAX_SPOKEN_ANSWER_DURATION_MS &&
        duration >= MIN_WORD_MS &&
        duration <= MAX_WORD_MS
      ) {
        this.clips.set(trimPunctuation(word.text), {
          endMs: timing.endMs,
          startMs: timing.startMs,
        });
      }
    }
  }

  forWords(words: PracticeWord[]): PracticeWord[] {
    return words.map((word) => {
      const takeClip = word.status === "different" && this.clips.get(trimPunctuation(word.text));
      return takeClip ? { ...word, takeClip } : word;
    });
  }
}
