import "server-only";
import { Output, generateText } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { type LessonProblem, formatLessonProblems } from "../lesson-writer/format-lesson-plan";
import { getLessonCheckModels } from "../quality/lesson-check-models";
import { lessonIssuesSchema, toLessonIssue } from "../quality/lesson-issues";
import { type LanguageLessonInputs, formatLanguageLessonInputs } from "./language-lesson";
import promptTemplate from "./language-lesson-check.prompt.md";

/**
 * At its default reasoning Opus 5.5 caught a planted "FRÉD-do" for "freddo" in 1 of 3 runs; at
 * medium it caught all 42 slips of the review eval, at the same cost, and flagged 3 of 27 clean runs
 * over arguable points (a final "m" a Brazilian reads as nasal). Low caught 7 of 12 Italian vowel
 * slips (5 Dec 2026, #3835).
 */
const defaultReasoning: Reasoning = "medium";

export type CheckLanguageLessonParams = LanguageLessonInputs & {
  /** Every screen as learners see it, in order. */
  screens: readonly { kind: string; content: unknown }[];
  /**
   * Set when `screens` are a fixed lesson: the previous review's `problems` and the 0-based screens
   * the writer changed to answer them.
   */
  earlierReview?: { changedScreens: readonly number[]; problems: readonly LessonProblem[] };
  writerModel: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatEarlierReview(earlier: CheckLanguageLessonParams["earlierReview"]): string {
  if (!earlier) {
    return "";
  }

  const changed = earlier.changedScreens.map((screen) => screen + 1).join(", ");

  return `
EARLIER_REVIEW:
${formatLessonProblems(earlier.problems)}

CHANGED_SCREENS: ${changed || "none"}
`;
}

export async function checkLanguageLesson(params: CheckLanguageLessonParams) {
  const {
    analytics,
    reasoning = defaultReasoning,
    screens,
    serviceTier,
    useFallback = true,
  } = params;

  const reviewers = getLessonCheckModels({ kind: "language", writerModel: params.writerModel });
  const model = params.model ?? reviewers.model;

  const providerOptions = buildProviderOptions({
    fallbackModels: reviewers.fallbackModels,
    model,
    serviceTier,
    useFallback,
  });

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.learnerLanguage,
    targetLanguage: params.targetLanguage,
    template: promptTemplate,
  });

  const numbered = screens.map((screen, index) => ({ screen: index + 1, ...screen }));

  const userPrompt = `${formatLanguageLessonInputs(params)}
SCREENS:
${JSON.stringify(numbered, null, 1)}
${formatEarlierReview(params.earlierReview)}`;

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: lessonIssuesSchema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "language-lesson-check",
  });

  const issues = result.output.issues.map((issue) =>
    toLessonIssue({ issue, screenCount: screens.length }),
  );

  return { data: { issues }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
