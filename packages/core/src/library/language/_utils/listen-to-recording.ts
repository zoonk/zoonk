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
import { toLineKey } from "../../../language/words/find-words";
import { type SpokenAnswerMatch, matchSpokenAnswer } from "../spoken-answer-match";
import { firstMatching } from "./first-matching";
import { type HearInput } from "./judge-recording";
import { type SoundOfSpeech } from "./sound-of-speech";
import { allSaid, compareTranscript, flipLine } from "./transcript-reading";
import { isAnotherSentence } from "./unsaid-line";

export type Listener = {
  isRight: boolean;
  /** Null when only the recording can tell whether this is the line. */
  match: SpokenAnswerMatch | null;
  saysAnother: boolean;
  /** Whether it says what a line from memory means, once that's been judged. */
  saysMeaning?: boolean;
  timings?: TimedWord[];
  transcript: string;
};

type HeardText = { text: string; timings?: TimedWord[] };

/** Null when the model failed, and no text when it heard no words. */
async function transcribe(
  { audio, language, userId }: HearInput,
  model?: TranscriptionModelId,
): Promise<HeardText | null> {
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

  return { text: normalizeTypedAnswer(text) ? text : "" };
}

/**
 * Azure's recognizer, the one listener here that isn't a language model, so it writes what it heard
 * instead of a sentence that makes more sense. Null when it's off or failed.
 */
async function recognize({ audio, language, userId }: HearInput): Promise<HeardText | null> {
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

  return recognized && { text: recognized.data.text, timings: recognized.data.words };
}

async function toListener({
  input: { expected, fromMemory, language, romanization },
  sounds,
  timings,
  transcript,
}: {
  input: HearInput;
  sounds: SoundOfSpeech;
  timings?: TimedWord[];
  transcript: string;
}): Promise<Listener> {
  const line = { expected, language, romanization };
  const compared = await compareTranscript({ ...line, heard: transcript, sounds });
  const flipped = compared?.match.isCorrect ? null : flipLine(line);

  const saysItFlipped =
    flipped !== null &&
    (await compareTranscript({ ...flipped, heard: transcript, sounds }))?.match.isCorrect === true;

  const match = saysItFlipped
    ? allSaid(matchSpokenAnswer({ expected, heard: transcript, language }))
    : (compared?.match ?? null);

  const saysAnotherLine =
    !match?.isCorrect &&
    fromMemory?.otherLines.some(
      (other) => matchSpokenAnswer({ expected: other, heard: transcript, language }).isCorrect,
    );

  return {
    isRight: Boolean(match?.isCorrect || saysAnotherLine),
    match,
    saysAnother: compared !== null && isAnotherSentence({ ...compared, language }),
    timings,
    transcript,
  };
}

/** Listeners mostly write the same words, which are judged once. */
class MeaningJudge {
  private readonly judged = new Map<string, Promise<boolean | undefined>>();
  private readonly input: HearInput;

  constructor(input: HearInput) {
    this.input = input;
  }

  /** Undefined for a line in view, and when nobody could tell. */
  read({ transcript }: Listener): Promise<boolean | undefined> {
    const key = toLineKey({ language: this.input.language, text: transcript });
    const judging = this.judged.get(key) ?? this.judge(transcript);
    this.judged.set(key, judging);
    return judging;
  }

  private async judge(transcript: string): Promise<boolean | undefined> {
    const { fromMemory } = this.input;

    if (!fromMemory) {
      return undefined;
    }

    const { data, error } = await safeAsync(() => fromMemory.saysTheMeaning(transcript));

    if (error) {
      logWarning("Couldn't judge what a line from memory said", withoutPayload(error));
    }

    return data ?? undefined;
  }
}

/**
 * Three listeners write down the recording at once, none of them told the line, and the first to
 * hear it settles it, or to hear anything else that says what a line from memory means. Otherwise
 * it's every one that heard words by the time it's `up`, the default transcriber first, whose own
 * answer (`defaultHeard`) is "" for silence and null for a failure.
 */
export async function listenToRecording({
  input,
  onDefault,
  sounds,
  up,
}: {
  input: HearInput;
  onDefault: (listener: Listener) => void;
  sounds: SoundOfSpeech;
  up: Promise<void>;
}): Promise<{ defaultHeard: string | null; listeners: Listener[]; right: Listener | null }> {
  const answers: { heard: HeardText | null; listener: Listener | null }[] = [];
  const meaning = new MeaningJudge(input);

  const asked = [transcribe(input), transcribe(input, NO_SPEECH_CHECK_MODEL), recognize(input)];

  const listening = asked.map(async (asking, index) => {
    const heard = await asking;

    const listener = heard?.text
      ? await toListener({ input, sounds, timings: heard.timings, transcript: heard.text })
      : null;

    answers[index] = { heard, listener };

    if (index === 0 && listener) {
      onDefault(listener);
    }

    if (!listener || listener.isRight) {
      return listener;
    }

    const saysMeaning = await meaning.read(listener);
    const judged = { ...listener, isRight: saysMeaning === true, saysMeaning };
    answers[index] = { heard, listener: judged };
    return judged;
  });

  // Started calls are paid for, so they finish and their cost is recorded even when the grade
  // doesn't wait for them.
  waitUntil(Promise.all(listening));

  const right = await Promise.race([
    firstMatching(listening, (listener) => listener?.isRight ?? false),
    up,
  ]);

  return {
    defaultHeard: answers[0]?.heard?.text ?? null,
    listeners: answers.flatMap((answer) => answer?.listener ?? []),
    right: right ?? null,
  };
}
