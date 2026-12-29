import { pickReviewers } from "../../_utils/model-family";

/**
 * On the lessons Opus writes, GPT-6 Astra caught every error with no false flag, and no model
 * outside OpenAI caught as many in the `lesson-quality-check` eval. GPT-6.3 Astra catches more but
 * blocks many clean lessons, and a block that fixes don't clear sets a live lesson aside.
 */
const WRITTEN_REVIEWERS = [
  "openai/gpt-6-astra",
  "openai/gpt-6.1-sol",
  "anthropic/claude-opus-5.6",
] as const;

/**
 * Terra writes alphabet lessons; Sonnet blocked every planted mistake in the review eval and passed
 * the clean ones, and 5.6 ties 5.5. Gemini 4 Hydrogen tied it, slower and dearer.
 */
const ALPHABET_REVIEWERS = [
  "anthropic/claude-sonnet-5.6",
  "google/gemini-3.8-flash",
  "openai/gpt-6.1-sol",
] as const;

/**
 * Italian spells open and closed e and o alike, and Opus caught every slip where Sonnet missed some
 * and flagged right vowels (`language-lesson-check` eval, #3835). No OpenAI model reviews these
 * lessons, since they block most clean ones over respellings.
 */
const LANGUAGE_REVIEWERS = ["anthropic/claude-opus-5.6", "google/gemini-3.8-flash"] as const;

const REVIEWERS = {
  alphabet: ALPHABET_REVIEWERS,
  language: LANGUAGE_REVIEWERS,
  written: WRITTEN_REVIEWERS,
} as const;

export function getLessonCheckModels({
  kind = "written",
  writerModel,
  writerModels,
}: {
  kind?: keyof typeof REVIEWERS;
  writerModel?: string;
  writerModels?: readonly string[];
}): { fallbackModels: string[]; model: string } {
  return pickReviewers({ reviewers: REVIEWERS[kind], writerModel, writerModels });
}
