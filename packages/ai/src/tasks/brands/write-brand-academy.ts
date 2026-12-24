import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { fillBoxLabel } from "./company-box-label";
import { countLinesInAnotherScript } from "./page-script";
import promptTemplate from "./write-brand-academy.prompt.md";

/**
 * Two blind readers compared its pages with Sonnet 5.6's and with the page they replace, for 16
 * companies (23 Dec 2026): Opus won 23 of the 32 reads, Sonnet 8, the old page 1.
 */
const defaultModel = "anthropic/claude-opus-5.6";
const defaultReasoning: Reasoning = "low";
const fallbackModels = ["openai/gpt-6.1-terra"] as const;

const CLOSING_MARK = /[\s.。…!！]+$/u;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
const courseSchema = z.object({
  product: z.string(),
  title: z.string(),
  line: z.string(),
  lessons: z.array(
    z.object({
      title: z.string(),
      does: z.object({ part: z.string(), quote: z.string() }).nullable(),
    }),
  ),
  picture: z.string(),
});

const schema = z.object({
  operated: z.array(z.string()),
  customers: z.array(
    z.object({
      who: z.string(),
      products: z.array(z.string()),
      wants: z.string(),
      struggles: z.array(z.string()),
      mistakes: z.array(z.string()),
      unknown: z.array(z.string()),
    }),
  ),
  promise: z.string(),
  shelves: z.array(z.object({ for: z.string(), courses: z.array(courseSchema) })),
  howTo: z.array(
    z.object({ product: z.string(), shelf: z.string(), courses: z.array(courseSchema) }),
  ),
  example: z.string(),
});
/* oxlint-enable sort-keys */

export type BrandAcademy = z.infer<typeof schema>;
export type BrandAcademyCourse = z.infer<typeof courseSchema>;

export type WriteBrandAcademyParams = {
  /** What the page has already, so a second website adds to it. Empty for a first one. */
  courses: readonly { for: string; titles: readonly string[] }[];
  domain: string;
  language: string;
  /** The website's public pages as text, the only source about the company. */
  pages: string;
  products: readonly { line: string; name: string }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

type Lesson = BrandAcademyCourse["lessons"][number];

function repairLesson({ isOperated, lesson }: { isOperated: boolean; lesson: Lesson }): Lesson {
  return {
    does:
      isOperated && lesson.does
        ? { part: toPlainLine(lesson.does.part), quote: lesson.does.quote }
        : null,
    title: toPlainLine(lesson.title).replace(CLOSING_MARK, ""),
  };
}

function repairCourse({
  course,
  operated,
}: {
  course: BrandAcademyCourse;
  operated: ReadonlySet<string>;
}): BrandAcademyCourse {
  const isOperated = operated.has(course.product);

  return {
    ...course,
    lessons: course.lessons.map((lesson) => repairLesson({ isOperated, lesson })),
    line: toPlainLine(course.line),
    title: toPlainLine(course.title).replace(CLOSING_MARK, ""),
  };
}

/** Keeps the courses that teach a product we were given; a name the model made up has none. */
function repair({
  academy,
  products,
}: {
  academy: BrandAcademy;
  products: WriteBrandAcademyParams["products"];
}): BrandAcademy {
  const names = new Set(products.map(({ name }) => name));
  const operated = new Set(academy.operated.filter((name) => names.has(name)));

  const repairAll = (courses: readonly BrandAcademyCourse[]) =>
    courses
      .filter((course) => names.has(course.product))
      .map((course) => repairCourse({ course, operated }));

  return {
    ...academy,
    example: toPlainLine(academy.example).replace(CLOSING_MARK, ""),
    howTo: academy.howTo
      .map(({ courses, product, shelf }) => ({
        courses: repairAll(courses),
        product,
        shelf: toPlainLine(shelf),
      }))
      .filter(({ courses }) => courses.length > 0),
    operated: [...operated],
    promise: toPlainLine(academy.promise),
    shelves: academy.shelves
      .map((shelf) => ({ courses: repairAll(shelf.courses), for: toPlainLine(shelf.for) }))
      .filter(({ courses }) => courses.length > 0),
  };
}

function listCourses({ howTo, shelves }: BrandAcademy): BrandAcademyCourse[] {
  return [...shelves, ...howTo].flatMap(({ courses }) => courses);
}

function describeCourses(courses: WriteBrandAcademyParams["courses"]): string {
  return courses
    .map((shelf) =>
      [`Shelf "${shelf.for}":`, ...shelf.titles.map((title) => `- ${title}`)].join("\n"),
    )
    .join("\n\n");
}

async function draftAcademy({
  analytics,
  courses,
  domain,
  language,
  model = defaultModel,
  pages,
  products,
  reasoning = defaultReasoning,
  useFallback = true,
}: WriteBrandAcademyParams) {
  const systemPrompt = fillBoxLabel({
    language,
    prompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: language,
      template: promptTemplate,
    }),
  });

  const userPrompt = [
    formatUntrustedInput({
      COURSES: describeCourses(courses) || "There are none yet.",
      DOMAIN: domain,
      PAGES: pages,
      PRODUCTS: products.map(({ line, name }) => `- ${name}: ${line}`).join("\n"),
    }),
    `Write the academy in ${getPromptLanguageName({ language })}.`,
  ].join("\n\n");

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("write-brand-academy"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "write-brand-academy",
  });

  failFilteredAnswer(result);

  return {
    data: repair({ academy: result.output, products }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}

/** Its product parts are claims until core finds each quote on the site. */
export function writeBrandAcademy(params: WriteBrandAcademyParams) {
  return draftAgainWhenFlawed({
    countProblems: ({ data }) =>
      countLinesInAnotherScript({
        language: params.language,
        lines: [
          data.promise,
          data.example,
          ...listCourses(data).flatMap(({ lessons, line, title }) => [
            title,
            line,
            ...lessons.map((lesson) => lesson.title),
          ]),
        ],
      }),
    draft: () => draftAcademy(params),
  });
}
