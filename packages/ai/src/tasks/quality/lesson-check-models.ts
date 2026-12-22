import { pickReviewers } from "../../_utils/model-family";

/**
 * On the 26 shared lessons Opus wrote on 8 Nov 2026, two blind judges confirmed 6 errors. Astra
 * found all 6 with no false flag at $0.037 a review on flex, Sol 4 and Opus 2, and Gemini 3.8
 * Flash, the reviewer before, passed 24 of those lessons. On those 6 errors among 18 cases (11 Nov
 * 2026), Fable caught 2 and Gemini 4 Carbon 5, but Carbon also flagged a clean lesson. On 18 PT
 * errors (18 Nov 2026), GPT-6.2 Astra caught all to GPT-6 Astra's 12 but held all 6 clean controls
 * over hedges a correct lesson can make, as GPT-6.2 Sol did; Gemini 4 Hydrogen caught 5. On those
 * runs (2 Dec 2026), Gemini 4 Neon caught 9 and held the clean production lesson in all 3 runs
 * ($114/1k, 116 s p95), and Ergo 1.0 caught 5. So an Opus-written lesson has no reviewer outside
 * OpenAI: no other evaluated model helped. On the review eval's 43 cases x 2 runs on today's
 * prompts (11 Dec 2026), after a Claude verifier found real errors in five lessons labeled clean,
 * GPT-6.3 Astra caught all 50 error runs to GPT-6 Astra's 47 but blocked 15 of 36 clean runs to 1,
 * mostly over points the verifier found true but minor. A block that a fix and two redrafts don't
 * clear sets a live lesson aside, and 6.3 has no flex tier ($43/1k against GPT-6 Astra's $28/1k on
 * flex), so GPT-6 Astra stays. Opus 5.6 judged 20 of 27 cases right to Opus 5.5's 16, at $41/1k
 * against $47, holding good lessons but passing no bad one (22 Dec 2026), so it backs both up.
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
 * Italian spells open and closed e and o alike. On the review eval's 23 cases x 3 runs (5 Dec 2026,
 * #3835), Opus 5.5 at medium reasoning caught all 42 slips and flagged 3 of 27 clean runs over
 * arguable points, at $29 per 1k reviews (14 s p95). Sonnet 5.5 ($17) caught 38 and flagged right
 * Italian vowels ("SÔ-pra" for "sopra") in 5 clean runs, and in real runs let a wrong vowel from
 * Terra's draft through in 5 of 6 lessons, where Opus caught every one. Gemini 3.8 Flash, the
 * fallback, caught 38 at its default reasoning and at medium ($13, 61 s p95). Asked for IPA of 55
 * Italian words, Grok 4.7, Kimi K3.1 and Flash-Lite read nearly every closed e and o as open. With
 * respellings for nine more pairs (7 Dec 2026), Opus caught 57 of 58 slips over 2 runs and flagged 1 of
 * 34 clean runs, not over a respelling ($37, 20 s p95); Flash caught 13 of 15 respellings ($20). Luna,
 * Terra and Sol blocked 9 to 12 of 12 clean runs over respelling conventions (11 Nov 2026), and
 * GPT-6.3 Astra caught all 60 slips but blocked 28 of 34 clean runs at $36/1k to Opus's $39/1k
 * (11 Dec 2026), so no OpenAI model reviews these lessons. Side by side on 30 cases at medium (22 Dec
 * 2026), Opus 5.6 and 5.5 each judged 28 right: 5.6 caught all 20 bad lessons and held 2 clean ones,
 * 5.5 caught 19 and held 1, at $44 against $46 per 1k and 15 s p95 against 19 s.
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
