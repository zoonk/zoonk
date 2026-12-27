import { readEvalAudio } from "@/lib/audio-files";
import { assertPaidScoring } from "@/lib/paid-scoring";
import { createFixedScore } from "@/lib/score";
import { type TaskScorer, type TokenUsage, toTokenUsage } from "@/lib/types";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import { matchClipReading } from "@zoonk/ai/tasks/audio/match-clip-reading";
import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import {
  type WordPronunciationCheck,
  checkWordPronunciation,
} from "@zoonk/ai/tasks/language/check-word-pronunciation";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { matchSpokenAnswer } from "@zoonk/core/library/language/spoken-answer-match";
import { ADDED_SPEECH, listeningVerdict } from "./listening-verdict";
import { type LanguageAudioInput, type LookAlike } from "./test-cases";

export type LanguageAudioOutput = { audioPath: string; costUsd: number | null; durationMs: number };

const PRONUNCIATION_MODEL = "google/gemini-3.8-flash";
const TRANSCRIPTION_MODEL = "openai/gpt-transcribe";

async function judgeLookAlike({
  audio,
  language,
  lookAlike,
  text,
}: {
  audio: Uint8Array;
  language: string;
  lookAlike: LookAlike;
  text: string;
}): Promise<{ usage: TokenUsage; verdict: WordPronunciationCheck }> {
  const { data, usage } = await checkWordPronunciation({
    audio,
    englishIpa: lookAlike.english,
    ipa: lookAlike.native,
    language,
    mediaType: "audio/mpeg",
    model: PRONUNCIATION_MODEL,
    word: text,
  });

  return { usage: toTokenUsage(usage), verdict: data };
}

function addUsage(left: TokenUsage, ...others: (TokenUsage | undefined)[]): TokenUsage {
  return others.reduce<TokenUsage>(
    (total, other) =>
      other
        ? {
            inputTokens: total.inputTokens + other.inputTokens,
            outputTokens: total.outputTokens + other.outputTokens,
          }
        : total,
    left,
  );
}

function countWords({ language, text }: { language: string; text: string }): number {
  const segmenter = new Intl.Segmenter(language, { granularity: "word" });
  return [...segmenter.segment(text)].filter((segment) => segment.isWordLike).length;
}

function collectVerdicts<const T extends readonly Promise<unknown>[]>(listeners: T) {
  return Promise.all(listeners).catch(async (error: unknown) => {
    // The other listeners can still incur charges after one fails.
    await Promise.allSettled(listeners);
    throw error;
  });
}

async function checkReading(audio: Uint8Array, { language, reading, text }: LanguageAudioInput) {
  if (!reading) {
    return;
  }

  const said = await checkClipReading({
    audio,
    language,
    mediaType: "audio/mpeg",
    model: PRONUNCIATION_MODEL,
    text,
    useFallback: false,
  });

  const { heard } = said.data;
  const conclusion = ` Requested /${reading.ipa}/, heard /${heard}/ (${said.data.reading}).`;

  if (said.data.reading === "otherWords" || !heard) {
    return { conclusion, matches: false, usage: toTokenUsage(said.usage) };
  }

  const match = await matchClipReading({ heard, language, reading, text, useFallback: false });

  return {
    conclusion,
    matches: match.data.matches,
    usage: addUsage(toTokenUsage(said.usage), toTokenUsage(match.usage)),
  };
}

export const scoreLanguageAudio: TaskScorer = async ({ output, testCase }) => {
  assertPaidScoring();
  const input = testCase.userInput as LanguageAudioInput;
  const { audioPath } = JSON.parse(output) as LanguageAudioOutput;
  const audio = await readEvalAudio(audioPath);

  const [transcript, pronunciation, ending, lookAlike, reading] = await collectVerdicts([
    transcribeSpeech({ audio, language: input.language, model: TRANSCRIPTION_MODEL }),
    assessPronunciation({
      audio,
      expectedText: input.text,
      language: input.language,
      mediaType: "audio/mpeg",
      model: PRONUNCIATION_MODEL,
    }),
    checkClipEnding({
      audio,
      language: input.language,
      mediaType: "audio/mpeg",
      model: PRONUNCIATION_MODEL,
      text: input.text,
    }),
    input.lookAlike
      ? judgeLookAlike({
          audio,
          language: input.language,
          lookAlike: input.lookAlike,
          text: input.text,
        })
      : Promise.resolve(null),
    checkReading(audio, input),
  ]);

  const match = matchSpokenAnswer({
    expected: input.text,
    heard: transcript.data.text,
    language: input.language,
  });

  const misheard = match.words.filter((word) => word.status !== "correct").map((word) => word.text);

  const unclear = pronunciation.data.words
    .filter((word) => word.status !== "correct")
    .map((word) => word.text);

  const transcriptAdded =
    countWords({ language: input.language, text: transcript.data.text }) >
    countWords({ language: input.language, text: input.text });

  const { readRight, score, status, unconfirmed } = listeningVerdict({
    flags: [
      { model: TRANSCRIPTION_MODEL, words: misheard },
      { model: PRONUNCIATION_MODEL, words: reading?.matches === false ? [input.text] : [] },
      { model: PRONUNCIATION_MODEL, words: unclear },
      {
        model: PRONUNCIATION_MODEL,
        words: lookAlike?.verdict.soundsNative === false ? [input.text] : [],
      },
      { model: TRANSCRIPTION_MODEL, words: transcriptAdded ? [ADDED_SPEECH] : [] },
      { model: PRONUNCIATION_MODEL, words: ending.data.added === "none" ? [] : [ADDED_SPEECH] },
    ],
    language: input.language,
    wordCount: match.words.length,
  });

  const listening = `${status}: eval-results/audio/${audioPath}.${
    unconfirmed.length > 0 ? ` Single-provider flags: ${unconfirmed.join(", ")}.` : ""
  }`;

  const lookAlikeConclusion = lookAlike
    ? ` As a look-alike it sounded ${lookAlike.verdict.soundsNative ? "native" : "english"} (called ${lookAlike.verdict.pronunciation}, /${lookAlike.verdict.heard}/).`
    : "";

  const conclusion = `${listening} Read "${input.text}". gpt-transcribe heard "${transcript.data.text}" (misheard ${JSON.stringify(misheard)}); the pronunciation check heard "${pronunciation.data.transcript}" (unclear ${JSON.stringify(unclear)}); the ending check heard "${ending.data.heard}" (added: ${ending.data.added}).${lookAlikeConclusion}${reading?.conclusion ?? ""}`;

  const judge = {
    modelId: PRONUNCIATION_MODEL,
    usage: addUsage(
      toTokenUsage(pronunciation.usage),
      toTokenUsage(ending.usage),
      lookAlike?.usage,
      reading?.usage,
    ),
  };

  if (score === null) {
    return { judge, listeningReview: { audioPath, conclusion }, score, steps: [] };
  }

  return {
    ...createFixedScore({ conclusion, score }),
    classification: { expected: "read right", predicted: readRight ? "read right" : "misread" },
    judge,
  };
};
