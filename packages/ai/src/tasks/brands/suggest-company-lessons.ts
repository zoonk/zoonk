import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import { fillDraftPrompt, tidyHeading, tidyLine } from "./drafted-lesson";
import promptTemplate from "./suggest-company-lessons.prompt.md";

/** The team's writer runs on the same one: it sorts a company's pages and never brings in its own. */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "anthropic/claude-sonnet-5.6", reasoning: "low" }] as const;

const lessonSchema = z.object({
  from: z.string(),
  page: z.int(),
  title: z.string(),
  to: z.string(),
});

const toSchema = (icons: readonly string[]) =>
  z.object({
    chapters: z.array(z.object({ lessons: z.array(lessonSchema), title: z.string() })),
    icon: z.enum([...icons]),
    leftOut: z.array(z.object({ page: z.int(), why: z.string() })),
    line: z.string(),
    needs: z.string(),
    pictures: z.array(z.object({ page: z.int(), picture: z.int() })),
    title: z.string(),
  });

export type SuggestedCourse = z.infer<ReturnType<typeof toSchema>>;

export type SuggestCompanyLessonsParams = {
  company: string;
  /** The map ends with pages from beside the course, each marked as one. */
  hasBeside?: boolean;
  /** The names of what can stand beside the course's title. */
  icons: readonly string[];
  /** What the company's own page says of the course its pages are from. */
  index: string;
  language: string;
  /** Each page by its number, with what it holds and its headings. */
  pages: string;
  /** Pictures sent beside the pages, where no page says what they show. */
  pictures: readonly { data: Uint8Array; mediaType: string }[];
  product: string;
  task: string;
  analytics?: AiGenerationContext;
  /** Throws for a course with nothing in it, so nobody is billed for it. */
  assertUsable?: (course: SuggestedCourse) => void;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function tidyCourse({
  chapters,
  icon,
  leftOut,
  line,
  needs,
  pictures,
  title,
}: SuggestedCourse): SuggestedCourse {
  return {
    chapters: chapters.map((chapter) => ({
      lessons: chapter.lessons.map((lesson) => ({ ...lesson, title: tidyHeading(lesson.title) })),
      title: tidyHeading(chapter.title),
    })),
    icon,
    leftOut: leftOut.map(({ page, why }) => ({ page, why: tidyLine(why) })),
    line: tidyHeading(line),
    needs: tidyHeading(needs),
    pictures,
    title: tidyHeading(title),
  };
}

export async function suggestCompanyLessons({
  analytics,
  assertUsable,
  company,
  hasBeside = false,
  icons,
  index,
  language,
  model = defaultModel,
  pages,
  pictures,
  product,
  reasoning = defaultReasoning,
  task,
  useFallback = true,
}: SuggestCompanyLessonsParams) {
  const systemPrompt = fillDraftPrompt({
    language,
    template: promptTemplate,
    variants: {
      beside: hasBeside,
      index: index !== "",
      pictures: pictures.length > 0,
      task: task !== "",
    },
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    PRODUCT: product,
    ...(task && { GOAL: task }),
    ...(index && { INDEX: index }),
    PAGES: pages,
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    assertUsable: (answer) => assertUsable?.(tidyCourse(answer)),
    fallbackModels,
    files: pictures.map((picture, at) => ({ ...picture, label: `[picture ${at + 1}]` })),
    model,
    reasoning,
    schema: toSchema(icons),
    serviceTier: taskServiceTier("suggest-company-lessons"),
    systemPrompt,
    task: "suggest-company-lessons",
    useFallback,
    userPrompt,
  });

  return {
    data: tidyCourse(result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
