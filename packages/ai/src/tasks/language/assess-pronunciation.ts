import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import regionalFormsPrompt from "../_utils/regional-forms.prompt.md";
import { runObjectTask } from "../_utils/run-object-task";
import {
  type PronouncedWord,
  splitExpectedWords,
  toPronouncedWords,
} from "./_utils/pronunciation-words";
import taskPrompt from "./assess-pronunciation.prompt.md";

const promptTemplate = `${taskPrompt}\n${regionalFormsPrompt}`;

/**
 * No fallback: other providers' audio models on AI Gateway take only MP3 or WAV, not the WebM and
 * MP4 learners record. Gemini 4 Hydrogen was right less often than Flash, wrongly rejected more
 * good clips and costs more.
 */
const defaultModel = "google/gemini-3.8-flash";

/**
 * Hears whether words were said at all about as well as Flash, in 1.3 seconds where Flash takes 3.6
 * and a learner stops waiting at 4.3. It misses most words that came out a little wrong.
 */
const ifSaidModel = "google/gemini-3.5-flash-lite";

/**
 * With the transcript as a second listener's guess, low reasoning judges better than the default
 * reasoning without it, sooner and for less.
 */
const defaultReasoning: Reasoning = "low";

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the model writes what it heard before judging each word. */
const schema = z.object({
  transcript: z.string(),
  words: z.array(
    z.object({
      number: z.number().int(),
      status: z.enum(["correct", "different", "missed"]),
      heard: z.string().nullable(),
      issue: z.enum(["sound", "stress"]).nullable(),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

export type AssessPronunciationSchema = {
  /** "" when nobody spoke. */
  transcript: string;
  words: PronouncedWord[];
};

export type AssessPronunciationParams = {
  /** Only whether each word was said, not how it came out. */
  asksIfSaid?: boolean;
  audio: Uint8Array;
  mediaType: string;
  expectedText: string;
  language: string;
  learnerLanguage?: string;
  romanization?: string | null;
  transcriberHeard?: string;
  model?: string;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** Without a known learner language, no rule names it, so only the sentence's language is filled. */
function buildSystemPrompt({
  language,
  learnerLanguage,
}: {
  language: string;
  learnerLanguage?: string;
}): string {
  const template = selectPromptVariants({
    template: promptTemplate,
    variants: { learnerLanguage: Boolean(learnerLanguage) },
  });

  return fillPromptLanguages({
    learnerLanguage: learnerLanguage ?? language,
    targetLanguage: language,
    template,
  });
}

function buildUserPrompt({
  expectedWords,
  expectedText,
  language,
  learnerLanguage,
  romanization,
  transcriberHeard,
}: {
  expectedWords: readonly string[];
  expectedText: string;
  language: string;
  learnerLanguage?: string;
  romanization?: string | null;
  transcriberHeard?: string;
}): string {
  const learnerLine = learnerLanguage
    ? `LEARNER_LANGUAGE: ${getPromptLanguageName({ language: learnerLanguage })}\n`
    : "";

  const reading = romanization ? `\nEXPECTED_PRONUNCIATION: ${romanization}` : "";
  const transcriber = transcriberHeard ? `\nTRANSCRIBER_HEARD: ${transcriberHeard}` : "";

  return `LANGUAGE: ${getPromptLanguageName({ language })}
${learnerLine}EXPECTED_SENTENCE: ${expectedText}${reading}${transcriber}
WORDS:
${expectedWords.map((word, index) => `${index + 1}. ${word}`).join("\n")}`;
}

/**
 * An accent a listener would understand passes. The model hears the audio itself, so it can judge
 * stress, which a transcript can't show. Nothing here stores the audio.
 */
export async function assessPronunciation({
  analytics,
  asksIfSaid = false,
  audio,
  expectedText,
  language,
  learnerLanguage,
  mediaType,
  model = asksIfSaid ? ifSaidModel : defaultModel,
  romanization,
  reasoning = defaultReasoning,
  transcriberHeard,
}: AssessPronunciationParams) {
  const expectedWords = splitExpectedWords(expectedText);

  const systemPrompt = buildSystemPrompt({ language, learnerLanguage });

  const userPrompt = buildUserPrompt({
    expectedText,
    expectedWords,
    language,
    learnerLanguage,
    romanization,
    transcriberHeard,
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels: [],
    file: { data: audio, mediaType },
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("assess-pronunciation"),
    systemPrompt,
    task: "assess-pronunciation",
    useFallback: false,
    userPrompt,
  });

  const data: AssessPronunciationSchema = {
    transcript: result.output.transcript.trim(),
    words: toPronouncedWords({ expectedWords, verdicts: result.output.words }),
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
