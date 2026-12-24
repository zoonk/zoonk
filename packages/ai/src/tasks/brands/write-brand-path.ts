import "server-only";
import { normalizeString } from "@zoonk/utils/string";
import { Output, generateText } from "ai";
import { z } from "zod";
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

type RawPath = z.infer<typeof chapterSchema> & { rules?: { lesson: number; rule: number }[] };

const pathWithRulesSchema = chapterSchema.extend({
  rules: z.array(z.object({ lesson: z.int(), rule: z.int() })),
});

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
  /** Left out when a path with more is wrong, not too long. */
  maxLessons?: number;
  /** What each has to be taught in one of the lessons, numbered from 1 in `input`. */
  rules?: readonly string[];
  task: keyof typeof TASK_WAITS;
  template: string;
  variants?: Record<string, boolean>;
};

type Draft = Awaited<ReturnType<typeof draftPath>>;

/** Each rule's lesson, by its place in the finished path. Null for a rule no lesson was given. */
function placeRules({
  lessons,
  raw,
  rules,
}: {
  lessons: BrandAnswer["lessons"];
  raw: RawPath;
  rules: readonly string[];
}): (number | null)[] {
  const titles = lessons.map(({ title }) => normalizeString(title));

  return rules.map((_, index) => {
    const given = raw.rules?.find(({ rule }) => rule === index + 1);
    const title = given && raw.lessons[given.lesson - 1]?.title;
    const place = title ? titles.indexOf(normalizeString(title)) : -1;
    return place === -1 ? null : place;
  });
}

async function draftPath({ flaws, path }: { flaws: readonly string[]; path: BrandPath }) {
  const {
    analytics,
    input,
    language,
    chain: [defaultModel, ...fallbackModels],
    maxLessons,
    model = defaultModel,
    reasoning = defaultReasoning,
    rules = [],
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

  const schema: z.ZodType<RawPath> = rules.length > 0 ? pathWithRulesSchema : chapterSchema;

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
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

  const lessons = chapter?.lessons.slice(0, maxLessons) ?? [];

  return {
    chapter: chapter ?? null,
    provenance,
    systemPrompt,
    taughtIn: placeRules({ lessons, raw: result.output, rules }),
    usage: result.usage,
    userPrompt,
  };
}

/**
 * One short chapter written from what a company publishes, and again when code finds a flaw. A path
 * that's still too long keeps its first lessons. Its input never holds a person's words.
 */
export async function writePathWithRules(path: BrandPath) {
  const findFlaws = ({ chapter, taughtIn }: Draft) =>
    chapter
      ? [
          ...path.findFlaws(chapter),
          ...taughtIn.flatMap((lesson, index) =>
            lesson === null ? [`No lesson was given rule ${index + 1}.`] : [],
          ),
        ]
      : ["It had no title or no lessons."];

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

export async function writeBrandPath(path: Omit<BrandPath, "rules">) {
  const { taughtIn: _taughtIn, ...written } = await writePathWithRules(path);
  return written;
}
