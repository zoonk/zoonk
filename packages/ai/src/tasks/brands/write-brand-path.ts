import "server-only";
import { Output, generateText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { type TASK_WAITS } from "../../task-waits";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { getVerbForm } from "../_utils/verb-form";
import { chapterSchema } from "../curriculum/_utils/course-outline-schema";
import { normalizeCourseOutline } from "../curriculum/_utils/normalize-course-outline";
import { type BrandAnswer } from "./brand-answer-rules";

const defaultReasoning: Reasoning = "none";

/** What every path's caller may choose. */
export type BrandPathOptions = {
  analytics?: AiGenerationContext;
  language: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

type BrandPath = BrandPathOptions & {
  /** The model that writes it, then the ones that take over when it can't. */
  chain: readonly [string, ...string[]];
  findFlaws: (path: Pick<BrandAnswer, "lessons">) => string[];
  /** Each a page, a posting or a name someone else wrote, quoted as data. */
  input: Record<string, string>;
  maxLessons: number;
  task: keyof typeof TASK_WAITS;
  template: string;
  variants?: Record<string, boolean>;
};

type Draft = Awaited<ReturnType<typeof draftPath>>;

async function draftPath({ flaws, path }: { flaws: readonly string[]; path: BrandPath }) {
  const {
    analytics,
    input,
    language,
    chain: [defaultModel, ...fallbackModels],
    model = defaultModel,
    reasoning = defaultReasoning,
    task,
    template,
    useFallback = true,
    variants,
  } = path;

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: selectPromptVariants({
      template,
      variants: { ...variants, redraft: flaws.length > 0 },
    }),
  });

  const userPrompt = [
    `VERB_FORM: ${getVerbForm(language)}`,
    ...(flaws.length > 0 ? [`FLAWS:\n${flaws.map((flaw) => `- ${flaw}`).join("\n")}`] : []),
    formatUntrustedInput(input),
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
            serviceTier: taskServiceTier(task),
            useFallback,
          }),
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task,
  });

  failFilteredAnswer(result);

  const [chapter] = normalizeCourseOutline({
    level: "beginner",
    raw: { chapters: [result.output] },
    requiredSkillKeys: [],
  }).chapters;

  return { chapter: chapter ?? null, provenance, systemPrompt, usage: result.usage, userPrompt };
}

/**
 * One short chapter written from what a company publishes, and again when code finds a flaw. A path
 * that's still too long keeps its first lessons. Its input never holds a person's words.
 */
export async function writeBrandPath(path: BrandPath) {
  const findFlaws = ({ chapter }: Draft) =>
    chapter ? path.findFlaws(chapter) : ["It had no title or no lessons."];

  const { chapter, ...run } = await draftAgainWhenFlawed<Draft>({
    countProblems: (draft) => findFlaws(draft).length,
    draft: (previous) => draftPath({ flaws: previous ? findFlaws(previous) : [], path }),
  });

  if (!chapter) {
    throw new Error(`${path.task} wrote no lessons.`);
  }

  const data: BrandAnswer = { ...chapter, lessons: chapter.lessons.slice(0, path.maxLessons) };
  return { ...run, data };
}
