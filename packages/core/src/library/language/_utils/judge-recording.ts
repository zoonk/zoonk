import "server-only";
import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import {
  type AssessPronunciationSchema,
  assessPronunciation,
} from "@zoonk/ai/tasks/language/assess-pronunciation";
import { toError } from "@zoonk/utils/error";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import { type SpokenAnswerMatch, withWords } from "../spoken-answer-match";
import { type SpokenAudio } from "./spoken-audio";

export type HeardSentence = { match: SpokenAnswerMatch; transcript: string };

export type HearInput = {
  audio: SpokenAudio;
  expected: string;
  /**
   * Set for a line said without seeing it: the other lines that are as right (`otherLines`). A line
   * in view is only right as written.
   */
  fromMemory?: { otherLines: readonly string[] };
  language: string;
  learnerLanguage?: string;
  romanization?: string | null;
  userId: string;
};

/**
 * A word is wrong only when both listens hear it wrong. A listen that fails leaves the other to
 * grade alone.
 */
const JUDGE_LISTENS = 2;

function countFlagged({ words }: AssessPronunciationSchema): number {
  return words.filter((word) => word.status !== "correct").length;
}

/** Fewer flagged words, then a transcript with words, so silence never outranks heard speech. */
function isKinder(listen: AssessPronunciationSchema, than: AssessPronunciationSchema): boolean {
  const flagged = countFlagged(listen) - countFlagged(than);
  return flagged < 0 || (flagged === 0 && !normalizeTypedAnswer(than.transcript));
}

async function listenTwice(input: HearInput & { transcriberHeard?: string }) {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Every rejection is read below: thrown when no listen answered, warned when another did.
  const settled = await Promise.allSettled(
    Array.from({ length: JUDGE_LISTENS }, async () => {
      const { data } = await assessPronunciation({
        analytics: { contentScope: "personal", distinctId: input.userId },
        audio: input.audio.bytes,
        expectedText: input.expected,
        language: input.language,
        learnerLanguage: input.learnerLanguage,
        mediaType: input.audio.mediaType,
        romanization: input.romanization,
        transcriberHeard: input.transcriberHeard,
      });

      return data;
    }),
  );

  const listens = settled.flatMap((listen) =>
    listen.status === "fulfilled" ? [listen.value] : [],
  );

  const [failure] = settled.flatMap((listen) => (listen.status === "rejected" ? [listen] : []));

  if (listens.length === 0 && failure) {
    throw failure.reason;
  }

  if (failure) {
    logWarning(
      "A pronunciation listen failed; grading with the other",
      toError(failure.reason).name,
    );
  }

  return listens;
}

export async function assessWordByWord(
  input: HearInput & { transcriberHeard?: string },
): Promise<HeardSentence> {
  const listens = await listenTwice(input);

  const kindest = listens.reduce((kinder, listen) => (isKinder(listen, kinder) ? listen : kinder));

  const words = kindest.words.map(({ heard, status, text }, index) =>
    listens.every((listen) => listen.words[index]?.status !== "correct")
      ? { heard, status, text }
      : { heard: null, status: "correct" as const, text },
  );

  return {
    match: withWords(
      words,
      normalizeTypedAnswer(kindest.transcript, getBaseLanguage(input.language)),
    ),
    transcript: kindest.transcript,
  };
}
