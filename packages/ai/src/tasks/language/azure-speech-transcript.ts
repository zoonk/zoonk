import "server-only";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { z } from "zod";
import { withAiLock } from "../../_utils/ai-exit";
import { isTestEnvironment } from "../../_utils/is-test-environment";
import { isAiSpendDisabled } from "../../_utils/no-ai-spend";
import { assertLocalSpend, countLocalSpend } from "../../local-spend/local-gateway";
import { computeCallCostUsd } from "../../pricing/call-cost";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { startTaskRun } from "../../provenance/run-task-generation";
import { getAzureSpeechLocale } from "./_utils/azure-speech-locales";

const AZURE_SPEECH_MODEL = "azure/fast-transcription";

const API_VERSION = "2025-10-15";

/**
 * Fast transcription answered real learners' takes in 0.3 s at the median and 1.2 s on a fresh
 * connection (4 Dec 2026). The check is optional, so a slow answer is dropped instead of waited on.
 */
const TIMEOUT_MS = 5000;

const azureFetch = withAiLock("azure");

/** Changes to how the service is called; there's no prompt to version. */
const CALL_VERSION = "1";

const timedWordSchema = z
  .object({
    durationMilliseconds: z.int().positive(),
    offsetMilliseconds: z.int().nonnegative(),
    text: z.string().trim().min(1),
  })
  .transform(({ durationMilliseconds, offsetMilliseconds, text }) => ({
    endMs: offsetMilliseconds + durationMilliseconds,
    startMs: offsetMilliseconds,
    text,
  }));

export type TimedWord = z.infer<typeof timedWordSchema>;

const responseSchema = z.object({
  combinedPhrases: z.array(z.object({ text: z.string() })),
  durationMilliseconds: z.number(),
  phrases: z.unknown().optional(),
});

function readCredentials(): { key: string; region: string } | null {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim();

  if (!key || !region || isTestEnvironment() || isAiSpendDisabled()) {
    return null;
  }

  return { key, region };
}

export type AzureSpeechTranscriptParams = {
  audio: Uint8Array;
  mediaType: string;
  language: string;
  analytics?: AiGenerationContext;
};

/**
 * Azure AI Speech's recognizer writes the words it hears and is never told the sentence. Unlike the
 * language models that transcribe for us, it doesn't rewrite a reading into a sentence that makes
 * more sense: on synthetic clips of 王明 said with a wrong tone and a wrong final, it wrote 汪明 and
 * 王民, where gpt-transcribe wrote the second as 王明. It reads the WebM and MP4 learners record,
 * and fast transcription keeps neither the audio nor the transcript after it answers (Microsoft
 * Learn, "Data, privacy, and security for Speech to text", 4 Dec 2026). Null when Azure isn't set
 * up or can't hear the language.
 */
export async function transcribeWithAzureSpeech({
  analytics,
  audio,
  language,
  mediaType,
}: AzureSpeechTranscriptParams) {
  const credentials = readCredentials();
  const locale = getAzureSpeechLocale(language);

  if (!credentials || !locale) {
    return null;
  }

  await assertLocalSpend();

  const run = startTaskRun({
    analytics,
    promptVersion: CALL_VERSION,
    systemPrompt: "",
    task: "azure-speech-transcript",
  });

  const form = new FormData();
  form.append("audio", new Blob([new Uint8Array(audio)], { type: mediaType }));
  form.append("definition", JSON.stringify({ locales: [locale], profanityFilterMode: "None" }));

  const result = await run.attempt(async () => {
    const response = await azureFetch(
      `https://${credentials.region}.api.cognitive.microsoft.com/speechtotext/transcriptions:transcribe?api-version=${API_VERSION}`,
      {
        body: form,
        headers: { "Ocp-Apim-Subscription-Key": credentials.key },
        method: "POST",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );

    if (!response.ok) {
      throw new Error(`Azure Speech answered ${response.status}: ${await response.text()}`);
    }

    return responseSchema.parse(await response.json());
  }, AZURE_SPEECH_MODEL);

  const usage = { audioSeconds: result.durationMilliseconds / MS_PER_SECOND };

  const provenance = await run.finish((details) => ({
    ...details,
    costUsd: computeCallCostUsd({ model: AZURE_SPEECH_MODEL, usage }),
    model: AZURE_SPEECH_MODEL,
    provider: "azure",
    requestedModel: AZURE_SPEECH_MODEL,
    usage,
  }));

  countLocalSpend({ model: AZURE_SPEECH_MODEL, usd: provenance.costUsd });

  const text = result.combinedPhrases
    .map((phrase) => phrase.text)
    .join(" ")
    .trim();

  const phrases = z
    .array(z.object({ words: z.array(timedWordSchema).min(1) }))
    .safeParse(result.phrases);

  const words = phrases.data?.flatMap((phrase) => phrase.words) ?? [];

  const ordered = words.every(
    (word, index) =>
      word.startMs >= (words[index - 1]?.endMs ?? 0) && word.endMs <= result.durationMilliseconds,
  );

  return { data: { text, words: ordered ? words : [] }, provenance };
}
