import { pickReviewers } from "../../_utils/model-family";

/**
 * On the lessons Opus writes, Astra 6 caught every error with no false flag (8 Nov 2026), and no model
 * outside OpenAI caught enough of them in the `lesson-quality-check` eval. GPT-6.3 Astra caught more but
 * blocked 15 of 36 clean runs to 1 (11 Dec 2026), and a block that fixes don't clear sets a live lesson
 * aside.
 */
const WRITTEN_REVIEWERS = [
  "openai/gpt-6-astra",
  "openai/gpt-6.1-sol",
  "anthropic/claude-opus-5.6",
] as const;

/**
 * Luna writes alphabet lessons; Sonnet 5.5 blocked all 20 planted mistakes in the review eval (9 Oct
 * 2026). Gemini 4 Hydrogen tied it (6 of 6 caught, no clean holds) on 18 Nov 2026 at $25.75/1k
 * against $15.22/1k, with a 39 s p95 against 8 s. Sonnet 5.6 caught all 12 planted runs and passed
 * all 6 clean ones (21 Dec 2026, 3 lessons x 6 runs); side by side it ties Sonnet 5.5 on every run at
 * $18.36/1k against $16.61, so the newer one reviews now.
 */
const ALPHABET_REVIEWERS = [
  "anthropic/claude-sonnet-5.6",
  "google/gemini-3.8-flash",
  "openai/gpt-6.1-sol",
] as const;

/**
 * Italian spells open and closed e and o alike, and Opus caught all 42 slips where Sonnet missed some and
 * flagged right vowels (`language-lesson-check` eval, 5 Dec 2026, #3835); 5.6 tied 5.5 (22 Dec 2026). No
 * OpenAI model reviews these lessons, since they block most clean ones over respellings (11 Dec 2026).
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
