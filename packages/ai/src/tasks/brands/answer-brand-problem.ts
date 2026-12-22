import "server-only";
import { Output, generateText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { getVerbForm } from "../_utils/verb-form";
import { chapterSchema } from "../curriculum/_utils/course-outline-schema";
import { normalizeCourseOutline } from "../curriculum/_utils/normalize-course-outline";
import template from "./answer-brand-problem.prompt.md";
import { type BrandAnswer, MAX_ANSWER_LESSONS, findBrandAnswerFlaws } from "./brand-answer-rules";

/**
 * On 10 needs in 5 languages (22 Dec 2026), Terra and Luna both passed every code check. Read side by
 * side, Terra's lessons were the more concrete, and it answered in less than half of Luna's time for
 * under a cent. No blind comparison has run yet.
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

export type AnswerBrandProblemParams = {
  company: string;
  language: string;
  /** Pages the company publishes, as text; empty when it has almost nothing online. */
  pages: string;
  /** The need in general words, never one person's. */
  problem: { summary: string; title: string };
  products: readonly { line: string; name: string }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

type Draft = Awaited<ReturnType<typeof draftAnswer>>;

async function draftAnswer({
  flaws,
  params,
}: {
  flaws: readonly string[];
  params: AnswerBrandProblemParams;
}) {
  const {
    analytics,
    company,
    language,
    model = defaultModel,
    pages,
    problem,
    products,
    reasoning = defaultReasoning,
    useFallback = true,
  } = params;

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: selectPromptVariants({ template, variants: { redraft: flaws.length > 0 } }),
  });

  const userPrompt = [
    `VERB_FORM: ${getVerbForm(language)}`,
    ...(flaws.length > 0 ? [`FLAWS:\n${flaws.map((flaw) => `- ${flaw}`).join("\n")}`] : []),
    formatUntrustedInput({
      COMPANY: company,
      NEED: problem.title,
      PAGES: pages || "(The company has no page that describes how its products work.)",
      PRODUCTS: products.map(({ line, name }) => `- ${name}: ${line}`).join("\n"),
      SITUATION: problem.summary,
    }),
  ].join("\n\n");

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema: chapterSchema }),
          prompt: userPrompt,
          providerOptions: buildProviderOptions({
            fallbackModels,
            model,
            serviceTier: taskServiceTier("answer-brand-problem"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "answer-brand-problem",
  });

  failFilteredAnswer(result);

  const [chapter] = normalizeCourseOutline({
    level: "beginner",
    raw: { chapters: [result.output] },
    requiredSkillKeys: [],
  }).chapters;

  return { chapter: chapter ?? null, provenance, systemPrompt, usage: result.usage, userPrompt };
}

function findDraftFlaws({ chapter }: Draft): string[] {
  return chapter ? findBrandAnswerFlaws(chapter) : ["It had no title or no lessons."];
}

/**
 * Shared by everyone with the need: its input holds only the general problem and what the company
 * publishes. A path that's too long after a second draft keeps its first ten lessons.
 */
export async function answerBrandProblem(params: AnswerBrandProblemParams) {
  const kept = await draftAgainWhenFlawed<Draft>({
    countProblems: (draft) => findDraftFlaws(draft).length,
    draft: (previous) => draftAnswer({ flaws: previous ? findDraftFlaws(previous) : [], params }),
  });

  const { chapter, ...run } = kept;

  if (!chapter) {
    throw new Error("The answer to a company's problem has no lessons.");
  }

  const data: BrandAnswer = { ...chapter, lessons: chapter.lessons.slice(0, MAX_ANSWER_LESSONS) };
  return { ...run, data };
}
