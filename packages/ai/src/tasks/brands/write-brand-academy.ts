import "server-only";
import { normalizeString } from "@zoonk/utils/string";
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
import { selectPromptVariants } from "../_utils/prompt-variants";
import { fillPageWords } from "./company-box-label";
import { countLinesInAnotherScript } from "./page-script";
import promptTemplate from "./write-brand-academy.prompt.md";

/**
 * Two blind readers compared its pages with Sonnet 5.6's and with the page they replace, for 16
 * companies (23 Dec 2026): Opus won 23 of the 32 reads, Sonnet 8, the old page 1.
 */
const defaultModel = "anthropic/claude-opus-5.6";
const defaultReasoning: Reasoning = "low";
const fallbackModels = ["openai/gpt-6.1-terra"] as const;

/** What the prompt asks for at most. Each course is checked and gets a picture, so more costs more. */
const MOST = { howTo: 5, lessons: 6, shelf: 6, shelves: 3 };

const CLOSING_MARK = /[\s.。…!！]+$/u;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
const courseFields = {
  title: z.string(),
  line: z.string(),
  lessons: z.array(
    z.object({
      title: z.string(),
      does: z.object({ part: z.string(), quote: z.string() }).nullable(),
    }),
  ),
  picture: z.string(),
};

const courseSchema = z.object({ product: z.string(), ...courseFields });

const askedCourseSchema = z.object({
  product: z.string(),
  question: z.number().int().nullable(),
  ...courseFields,
});

const planFields = {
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
};

function buildSchema(course: typeof askedCourseSchema | typeof courseSchema) {
  return z.object({
    ...planFields,
    shelves: z.array(z.object({ for: z.string(), courses: z.array(course) })),
    howTo: z.array(z.object({ product: z.string(), shelf: z.string(), courses: z.array(course) })),
    example: z.string(),
  });
}
/* oxlint-enable sort-keys */

export type BrandAcademyCourse = z.infer<typeof courseSchema> & {
  /** The number of the customers' question it answers; null when it starts from none. */
  question: number | null;
};

export type BrandAcademy = Omit<z.infer<ReturnType<typeof buildSchema>>, "howTo" | "shelves"> & {
  howTo: { courses: BrandAcademyCourse[]; product: string; shelf: string }[];
  shelves: { courses: BrandAcademyCourse[]; for: string }[];
};

type Draft = z.infer<ReturnType<typeof buildSchema>>;
type DraftCourse = Draft["shelves"][number]["courses"][number];

export type WriteBrandAcademyParams = {
  /** What the page has already, so a second website adds to it. Empty for a first one. */
  courses: readonly { for: string; titles: readonly string[] }[];
  domain: string;
  language: string;
  /** What the company publishes for its customers, as text: the only source about it. */
  pages: string;
  products: readonly { line: string; name: string }[];
  /** What its customers asked, the most asked first. Empty when nobody asked anything yet. */
  questions: readonly string[];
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

/** A lesson named twice in one course is one lesson, so the page never promises it again. */
function dropRepeats(lessons: readonly Lesson[]): Lesson[] {
  const titles = lessons.map((lesson) => normalizeString(lesson.title));
  return lessons.filter((_, index) => titles.indexOf(titles[index] ?? "") === index);
}

function repairCourse({
  course,
  operated,
  questions,
}: {
  course: DraftCourse;
  operated: ReadonlySet<string>;
  questions: number;
}): BrandAcademyCourse {
  const isOperated = operated.has(course.product);
  const asked = "question" in course ? course.question : null;

  return {
    ...course,
    lessons: dropRepeats(
      course.lessons.map((lesson) => repairLesson({ isOperated, lesson })),
    ).slice(0, MOST.lessons),
    line: toPlainLine(course.line),
    question: asked !== null && asked >= 1 && asked <= questions ? asked : null,
    title: toPlainLine(course.title).replace(CLOSING_MARK, ""),
  };
}

/** Keeps the courses that teach a product we were given; a name the model made up has none. */
function repair({
  academy,
  products,
  questions,
}: {
  academy: Draft;
  products: WriteBrandAcademyParams["products"];
  questions: number;
}): BrandAcademy {
  const names = new Set(products.map(({ name }) => name));
  const operated = new Set(academy.operated.filter((name) => names.has(name)));

  const repairAll = (courses: readonly DraftCourse[], most: number) =>
    courses
      .filter((course) => names.has(course.product))
      .slice(0, most)
      .map((course) => repairCourse({ course, operated, questions }));

  // One list for each product, the first it was given.
  const lists = [
    ...new Map(academy.howTo.toReversed().map((list) => [list.product, list])).values(),
  ]
    .toReversed()
    .filter((list) => names.has(list.product));

  return {
    ...academy,
    example: toPlainLine(academy.example).replace(CLOSING_MARK, ""),
    howTo: lists
      .map(({ courses, product, shelf }) => ({
        courses: repairAll(courses, MOST.howTo),
        product,
        shelf: toPlainLine(shelf),
      }))
      .filter(({ courses }) => courses.length > 0),
    operated: [...operated],
    promise: toPlainLine(academy.promise),
    shelves: academy.shelves
      .slice(0, MOST.shelves)
      .map((shelf) => ({
        courses: repairAll(shelf.courses, MOST.shelf),
        for: toPlainLine(shelf.for),
      }))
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
  questions,
  reasoning = defaultReasoning,
  useFallback = true,
}: WriteBrandAcademyParams) {
  const systemPrompt = fillPageWords({
    language,
    prompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: language,
      template: selectPromptVariants({
        template: promptTemplate,
        variants: { questions: questions.length > 0 },
      }),
    }),
  });

  const userPrompt = [
    formatUntrustedInput({
      COURSES: describeCourses(courses) || "There are none yet.",
      DOMAIN: domain,
      PAGES: pages,
      PRODUCTS: products.map(({ line, name }) => `- ${name}: ${line}`).join("\n"),
      ...(questions.length > 0 && {
        QUESTIONS: questions.map((question, index) => `${index + 1}. ${question}`).join("\n"),
      }),
    }),
    `Write the academy in ${getPromptLanguageName({ language })}.`,
  ].join("\n\n");

  const schema = buildSchema(questions.length > 0 ? askedCourseSchema : courseSchema);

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
    // What customers ask a company comes from its support, not from anything public.
    libraryInput: questions.length === 0,
    systemPrompt,
    task: "write-brand-academy",
  });

  failFilteredAnswer(result);

  return {
    data: repair({ academy: result.output, products, questions: questions.length }),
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
