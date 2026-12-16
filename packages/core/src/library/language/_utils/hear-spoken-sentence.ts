import "server-only";
import { waitUntil } from "@vercel/functions";
import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import {
  type AssessPronunciationSchema,
  assessPronunciation,
} from "@zoonk/ai/tasks/language/assess-pronunciation";
import {
  type TimedWord,
  transcribeWithAzureSpeech,
} from "@zoonk/ai/tasks/language/azure-speech-transcript";
import {
  NO_SPEECH_CHECK_MODEL,
  type TranscriptionModelId,
  transcribeSpeech,
} from "@zoonk/ai/tasks/language/transcribe-speech";
import { safeAsync, toError, withoutPayload } from "@zoonk/utils/error";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import {
  MAX_SPOKEN_ANSWER_DURATION_MS,
  MAX_SPOKEN_AUDIO_BYTES,
  isSpokenAudioMediaType,
} from "../spoken-answer-contract";
import {
  type SpokenAnswerMatch,
  type SpokenWordResult,
  matchSpokenAnswer,
} from "../spoken-answer-match";
import { readPlayedMs } from "./played-length";
import { type TakeClips } from "./take-clips";
import { needsSurnameCheck, transcriptReading } from "./transcript-reading";

export type SpokenAudio = { bytes: Uint8Array; mediaType: string };

export async function isValidSpokenAudio(audio: SpokenAudio): Promise<boolean> {
  if (
    audio.bytes.byteLength === 0 ||
    audio.bytes.byteLength > MAX_SPOKEN_AUDIO_BYTES ||
    !isSpokenAudioMediaType(audio.mediaType)
  ) {
    return false;
  }

  const playedMs = await readPlayedMs(audio.bytes);
  return playedMs !== null && playedMs <= MAX_SPOKEN_ANSWER_DURATION_MS;
}

type HeardSentence = { match: SpokenAnswerMatch; transcript: string };

type SentenceCheck = "fast" | "thorough";

type HearInput = {
  audio: SpokenAudio;
  expected: string;
  language: string;
  learnerLanguage?: string;
  romanization?: string | null;
  userId: string;
};

/** Null when the model failed, and "" when it heard no words. */
async function transcribe(
  { audio, language, userId }: HearInput,
  model?: TranscriptionModelId,
): Promise<string | null> {
  const { data: text, error } = await safeAsync(async () => {
    const { data } = await transcribeSpeech({
      analytics: { contentScope: "personal", distinctId: userId },
      audio: audio.bytes,
      language,
      model,
    });

    return data.text;
  });

  if (error) {
    logWarning(`Transcription with ${model ?? "the default model"} failed`, withoutPayload(error));
    return null;
  }

  return normalizeTypedAnswer(text) ? text : "";
}

/**
 * Azure's recognizer, the one listener here that isn't a language model, so it writes what it heard
 * instead of a sentence that makes more sense. Null when it's off, failed or took too long: grading
 * goes on without it.
 */
async function recognize({
  audio,
  expected,
  language,
  userId,
}: HearInput): Promise<(HeardSentence & { timings?: TimedWord[] }) | null> {
  const { data: recognized, error } = await safeAsync(() =>
    transcribeWithAzureSpeech({
      analytics: { contentScope: "personal", distinctId: userId },
      audio: audio.bytes,
      language,
      mediaType: audio.mediaType,
    }),
  );

  if (error) {
    logWarning("Azure Speech couldn't transcribe the recording", withoutPayload(error));
    return null;
  }

  if (!recognized) {
    return null;
  }

  const transcript = recognized.data.text;

  return {
    match: matchSpokenAnswer({ expected, heard: transcript, language }),
    timings: recognized.data.words,
    transcript,
  };
}

function withWords(words: SpokenWordResult[], normalizedHeard: string): SpokenAnswerMatch {
  const correct = words.filter((word) => word.status === "correct").length;

  return {
    isCorrect: words.length > 0 && correct === words.length,
    normalizedHeard,
    score: words.length === 0 ? 0 : correct / words.length,
    words,
  };
}

/**
 * The word-by-word judge writes the expected sentence for silence, noise or a cough, so it grades a
 * recording whose transcript has none of the sentence's words only once this check's model hears
 * speech: each transcriber alone misses some real one-syllable words. Without the check's answer
 * nothing tells silence from speech, so the answer isn't graded.
 */
async function spoke(noSpeechCheck: Promise<string | null>): Promise<boolean> {
  const check = await noSpeechCheck;

  if (check === null) {
    throw new Error("The no-speech check couldn't listen to the recording");
  }

  return check !== "";
}

function noSpeech({ expected, language }: HearInput): HeardSentence {
  return { match: matchSpokenAnswer({ expected, heard: "", language }), transcript: "" };
}

/**
 * The default transcriber wrote words for every real sentence we tried and heard nothing only in
 * some one-word answers, so a longer sentence it heard nothing of wasn't said in full.
 */
function isOneWord(input: HearInput): boolean {
  return noSpeech(input).match.words.length <= 1;
}

async function compareTranscript({
  expected,
  language,
  romanization,
  transcript,
  verifyExactReading,
}: HearInput & { transcript: string; verifyExactReading?: boolean }) {
  const input = { expected, heard: transcript, language };
  const match = matchSpokenAnswer(input);
  const heard = { match, transcript };

  if (match.isCorrect) {
    return { heard, listen: Boolean(verifyExactReading) };
  }

  const reading = await transcriptReading({ ...input, romanization });

  if (reading !== "equivalent") {
    return { heard, listen: reading === "listen" };
  }

  return {
    heard: {
      match: {
        ...match,
        isCorrect: true,
        score: 1,
        words: match.words.map(({ text }) => ({ heard: null, status: "correct" as const, text })),
      },
      transcript,
    },
    listen: false,
  };
}

/**
 * A word is wrong only when both listens hear it wrong. Grading labeled text-to-speech clips end to
 * end (4 Dec 2026, 2 runs each), correct readings passed 44 of 44 times against 41 with one listen
 * and real mistakes were caught 27 of 36 times against 29. A quiet opening "Dalla" that the
 * transcriber wrote as "Alla" passed 45 of 58 times against 36. A listen that fails leaves the
 * other to grade alone.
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

async function assessWordByWord(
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

/**
 * A word the models flagged counts as said right when Azure's recognizer, never told the sentence,
 * heard that word in its place: a listener understood it without the text to lean on. On 170 real
 * recordings (4 Dec 2026, 2 runs each), right readings marked wrong fell from 13 of 220 grades to 7
 * and words said right but flagged from 27 to 12, the 40 planted word swaps were all still caught,
 * and the wait fell from 10.3 s to 8.9 s at p90. Of the words experts scored as slips, it caught 90
 * of 138 against 95: the ones it let pass were words Azure heard as written.
 */
function clearRecognizedWords({
  heard,
  recognized,
}: {
  heard: HeardSentence;
  recognized: SpokenAnswerMatch;
}): HeardSentence {
  const words = heard.match.words.map((word, index) => {
    const recognizedWord = recognized.words[index];

    return word.status !== "correct" &&
      recognizedWord?.status === "correct" &&
      recognizedWord.text === word.text
      ? { heard: null, status: "correct" as const, text: word.text }
      : word;
  });

  return { ...heard, match: withWords(words, heard.match.normalizedHeard) };
}

async function hearWithModels({
  check,
  input,
  noSpeechCheck,
  transcript,
  verifyExactReading,
}: {
  check: SentenceCheck;
  input: HearInput;
  noSpeechCheck: Promise<string | null>;
  transcript: string | null;
  verifyExactReading: boolean;
}): Promise<HeardSentence> {
  if (transcript === "" && !isOneWord(input)) {
    return noSpeech(input);
  }

  if (!transcript) {
    return (await spoke(noSpeechCheck)) ? assessWordByWord(input) : noSpeech(input);
  }

  const { heard, listen } = await compareTranscript({ ...input, transcript, verifyExactReading });

  if (!listen && check === "fast" && !verifyExactReading) {
    return heard;
  }

  if (heard.match.score === 0 && !(await spoke(noSpeechCheck))) {
    return noSpeech(input);
  }

  const judged = await safeAsync(() =>
    assessWordByWord({ ...input, transcriberHeard: transcript }),
  );

  if (!judged.error) {
    return judged.data;
  }

  if (listen) {
    throw judged.error;
  }

  logWarning(
    "The thorough speech check failed; grading the transcript",
    withoutPayload(judged.error),
  );

  return heard;
}

/**
 * The providers back each other up, including for languages the transcriber refuses. A thorough
 * check, like a surname's, lets the judge grade even a transcript that settles the answer, unless
 * Azure's recognizer heard the whole sentence: it answers in about a third of the transcribers'
 * time, so that verdict doesn't wait for them.
 */
export async function hearSpokenSentence({
  check = "fast",
  clips,
  ...input
}: HearInput & { check?: SentenceCheck; clips?: TakeClips }): Promise<HeardSentence> {
  const transcribing = transcribe(input);
  const noSpeechCheck = transcribe(input, NO_SPEECH_CHECK_MODEL);

  // Started calls are paid for, so they finish and their cost is recorded even when the grade
  // doesn't wait for them.
  waitUntil(Promise.all([transcribing, noSpeechCheck]));

  // A transcript can spell a surname correctly even when the speaker used its ordinary reading.
  const verifyExactReading = await needsSurnameCheck(input);
  const recognizer = verifyExactReading ? null : await recognize(input);

  if (recognizer?.match.isCorrect) {
    return recognizer;
  }

  const heard = await hearWithModels({
    check,
    input,
    noSpeechCheck,
    transcript: await transcribing,
    verifyExactReading,
  });

  if (!recognizer || !heard.match.normalizedHeard) {
    return heard;
  }

  const verdict = clearRecognizedWords({ heard, recognized: recognizer.match });

  if (recognizer.timings && !verdict.match.isCorrect) {
    clips?.locate({
      language: input.language,
      recognized: recognizer.match.words,
      timings: recognizer.timings,
      transcript: recognizer.transcript,
      words: verdict.match.words,
    });
  }

  return verdict;
}
