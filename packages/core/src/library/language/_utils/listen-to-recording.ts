import "server-only";
import { waitUntil } from "@vercel/functions";
import { changesLine } from "@zoonk/ai/tasks/grading/changes-line";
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
import { hasLatinLetter, isWrittenInLatin, usesNonLatinScript } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import { getReadingScripts } from "@zoonk/utils/reading-script";
import { toLineKey } from "../../../language/words/find-words";
import { type SpokenAnswerMatch, matchSpokenAnswer, saysEveryWord } from "../spoken-answer-match";
import { firstMatching } from "./first-matching";
import { type HearInput } from "./judge-recording";
import { type SoundOfSpeech } from "./sound-of-speech";
import { allSaid, compareTranscript, flipLine } from "./transcript-reading";
import { isAnotherSentence } from "./unsaid-line";

export type Listener = {
  /** Whether it says the opposite, another number or another side, once that's been judged. */
  changesLine?: boolean;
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
  const isLine = compared?.match.isCorrect === true;
  const flipped = isLine ? null : flipLine(line);

  const saysItFlipped =
    flipped !== null &&
    (await compareTranscript({ ...flipped, heard: transcript, sounds }))?.match.isCorrect === true;

  const match = saysItFlipped
    ? allSaid(matchSpokenAnswer({ expected, heard: transcript, language }))
    : (compared?.match ?? null);

  const saysAnotherLine = fromMemory?.otherLines.some(
    (other) => matchSpokenAnswer({ expected: other, heard: transcript, language }).isCorrect,
  );

  return {
    isRight: isLine || saysAnotherLine === true,
    match,
    saysAnother: compared !== null && isAnotherSentence({ ...compared, language }),
    timings,
    transcript,
  };
}

/**
 * Whether a listener wrote letters the language isn't written in: it spelled out sounds it couldn't
 * place, so what they seem to say is a guess ("Anna Jenni death" for "Anna janai desu").
 */
function spellsOutSounds({ heard, language }: { heard: string; language: string }): boolean {
  const isReadInLatin = !usesNonLatinScript(language) || getReadingScripts(language).length > 0;
  return !isReadInLatin && hasLatinLetter(heard) && isWrittenInLatin(heard);
}

/** Listeners mostly write the same words, which are judged once. Undefined when nobody could tell. */
class TranscriptJudge {
  private readonly ask: (transcript: string) => Promise<boolean>;
  private readonly judged = new Map<string, Promise<boolean | undefined>>();
  private readonly language: string;

  constructor(input: { ask: (transcript: string) => Promise<boolean>; language: string }) {
    this.ask = input.ask;
    this.language = input.language;
  }

  read({ transcript }: Listener): Promise<boolean | undefined> {
    const key = toLineKey({ language: this.language, text: transcript });
    const judging = this.judged.get(key) ?? this.judge(transcript);
    this.judged.set(key, judging);
    return judging;
  }

  private async judge(transcript: string): Promise<boolean | undefined> {
    const { data, error } = await safeAsync(() => this.ask(transcript));

    if (error) {
      logWarning("Couldn't judge what a recording said", withoutPayload(error));
    }

    return data ?? undefined;
  }
}

/**
 * Three listeners write down the recording at once, none of them told the line, and the first to
 * hear it settles it, alone or with more words that don't turn it around, or to hear anything else
 * that says what a line from memory means. Otherwise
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
  const { expected, fromMemory, language, userId } = input;

  const changes = new TranscriptJudge({
    ask: (heard) =>
      changesLine({
        analytics: { contentScope: "personal", distinctId: userId },
        heard,
        line: expected,
      }),
    language,
  });

  const meaning =
    fromMemory &&
    new TranscriptJudge({
      ask: async (heard) =>
        !spellsOutSounds({ heard, language }) && fromMemory.saysTheMeaning(heard),
      language,
    });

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

    const readingMeaning = meaning?.read(listener);
    const changed = await changes.read(listener);
    const saysTheLine = listener.match !== null && saysEveryWord(listener.match);
    const compared = { ...listener, changesLine: changed, isRight: saysTheLine && !changed };
    answers[index] = { heard, listener: compared };

    if (compared.isRight || !readingMeaning) {
      return compared;
    }

    const saysMeaning = await readingMeaning;
    const judged = { ...compared, isRight: saysMeaning === true, saysMeaning };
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
