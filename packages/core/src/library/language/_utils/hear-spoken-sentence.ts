import "server-only";
import { waitUntil } from "@vercel/functions";
import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import {
  type TimedWord,
  transcribeWithAzureSpeech,
} from "@zoonk/ai/tasks/language/azure-speech-transcript";
import {
  NO_SPEECH_CHECK_MODEL,
  type TranscriptionModelId,
  transcribeSpeech,
} from "@zoonk/ai/tasks/language/transcribe-speech";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type SpokenAnswerMatch, matchSpokenAnswer, withWords } from "../spoken-answer-match";
import { type HearInput, type HeardSentence, assessWordByWord } from "./judge-recording";
import { type TakeClips } from "./take-clips";
import { needsSurnameCheck, transcriptReading } from "./transcript-reading";
import { findUnsaid } from "./unsaid-line";

type SentenceCheck = "fast" | "thorough";

/** `onMiss` gets each transcript that isn't the line before the recording is judged word by word. */
type OnMiss = (heard: HeardSentence) => void;

/**
 * The words heard, against the line. Another right line said from memory is right, and its words say
 * which of the asked line's it left out.
 */
function matchLine({
  expected,
  fromMemory,
  heard,
  language,
}: Pick<HearInput, "expected" | "fromMemory" | "language"> & { heard: string }): SpokenAnswerMatch {
  const match = matchSpokenAnswer({ expected, heard, language });

  const saysAnother =
    !match.isCorrect &&
    fromMemory?.otherLines.some(
      (line) => matchSpokenAnswer({ expected: line, heard, language }).isCorrect,
    );

  return saysAnother ? { ...match, isCorrect: true, score: 1 } : match;
}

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
  fromMemory,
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
    match: matchLine({ expected, fromMemory, heard: transcript, language }),
    timings: recognized.data.words,
    transcript,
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
 * The default transcriber hears nothing only in some one-word answers, so a longer sentence it
 * heard nothing of wasn't said in full.
 */
function isOneWord(input: HearInput): boolean {
  return noSpeech(input).match.words.length <= 1;
}

async function compareTranscript({
  expected,
  fromMemory,
  language,
  romanization,
  transcript,
  verifyExactReading,
}: HearInput & { transcript: string; verifyExactReading?: boolean }) {
  const input = { expected, heard: transcript, language };
  const match = matchLine({ ...input, fromMemory });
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
 * A word the models flagged counts as said right when Azure's recognizer, never told the sentence,
 * heard that word in its place: a listener understood it without the text to lean on.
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

/**
 * A miss every listener's transcript settles, so the learner doesn't wait for the judge to hear
 * that words weren't said. One listener alone can drop or rewrite words that were.
 */
async function hearUnsaid({
  input: { expected, fromMemory, language },
  noSpeechCheck,
  recognized,
  transcript,
}: {
  input: HearInput;
  noSpeechCheck: Promise<string | null>;
  recognized?: string;
  transcript: string;
}): Promise<HeardSentence | null> {
  const read = (heard: string) =>
    findUnsaid({ expected, fromMemory: fromMemory !== undefined, heard, language });

  const match = read(transcript);

  if (!match || (recognized && !read(recognized))) {
    return null;
  }

  const second = await noSpeechCheck;
  return second && read(second) ? { match, transcript } : null;
}

async function hearWithModels({
  check,
  input,
  noSpeechCheck,
  onMiss,
  recognized,
  transcript,
  verifyExactReading,
}: {
  check: SentenceCheck;
  input: HearInput;
  noSpeechCheck: Promise<string | null>;
  onMiss?: OnMiss;
  recognized?: string;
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

  if (check === "fast" && !verifyExactReading) {
    const unsaid = await hearUnsaid({ input, noSpeechCheck, recognized, transcript });

    if (unsaid) {
      return unsaid;
    }
  }

  if (!heard.match.isCorrect) {
    onMiss?.(heard);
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
 * Azure's recognizer heard the whole sentence: it answers well before the transcribers, so that
 * verdict doesn't wait for them.
 */
export async function hearSpokenSentence({
  check = "fast",
  clips,
  onMiss,
  ...input
}: HearInput & {
  check?: SentenceCheck;
  clips?: TakeClips;
  onMiss?: OnMiss;
}): Promise<HeardSentence> {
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
    onMiss,
    recognized: recognizer?.transcript,
    transcript: await transcribing,
    verifyExactReading,
  });

  if (!recognizer || heard.match.isCorrect || !heard.match.normalizedHeard) {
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
