import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import promptTemplate from "./organize-academy.prompt.md";
import { countLinesInAnotherScript } from "./page-script";

/**
 * Read side by side on 10 real companies in 7 languages (28 Dec 2026): Sonnet filed courses where a
 * customer would look and kept a business owner's apart from everyone else's. Haiku, at a tenth of
 * the cost, mixed them on the bank and made an "Other"; Terra and Luna made topics of one course.
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "none" }] as const;

/** They stand in one row, and a person reads them all to pick one. */
export const MAX_ACADEMY_TOPICS = 7;

const CLOSING_MARK = /[\s.。…!！]+$/u;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
function buildSchema(languages: readonly string[]) {
  const names = z.object(Object.fromEntries(languages.map((language) => [language, z.string()])));

  return z.object({
    wants: z.array(z.object({ course: z.int(), want: z.string() })),
    topics: z.array(z.object({ existing: z.int().nullable(), names, courses: z.array(z.int()) })),
  });
}
/* oxlint-enable sort-keys */

type Draft = z.infer<ReturnType<typeof buildSchema>>;

/** By language. */
type TopicNames = Partial<Record<string, string>>;

export type AcademyTopic = {
  /** Which of `courses` it holds, by their place in the list. */
  courses: number[];
  /** Its place in `topics`, or null for a new one. */
  existing: number | null;
  names: TopicNames;
};

export type OrganizeAcademyParams = {
  company: string;
  /** The ones to file. */
  courses: readonly { line: string; product: string; title: string }[];
  /** The app languages the page is written in. */
  languages: readonly string[];
  products: readonly { line: string; name: string }[];
  /** The page's topics so far, with the titles of the courses each one holds. */
  topics: readonly { courses: readonly string[]; names: TopicNames }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function describeTopics(topics: OrganizeAcademyParams["topics"]): string {
  return topics
    .map(({ courses, names }, index) => {
      const name = Object.entries(names).map(([language, text]) => `${language}: ${text}`);

      return [`${index + 1}. ${name.join(" | ")}`, ...courses.map((title) => `   - ${title}`)].join(
        "\n",
      );
    })
    .join("\n");
}

function toName(name: string): string {
  return toPlainLine(name).replace(CLOSING_MARK, "");
}

function lacksNames({ languages, topics }: Pick<OrganizeAcademyParams, "languages" | "topics">) {
  return topics.filter(({ names }) => languages.some((language) => !names[language]));
}

/** Numbers are from 1 in the prompt. A course filed twice stays where it was filed first. */
function toTopics({
  draft,
  params: { courses, topics },
}: {
  draft: Draft;
  params: OrganizeAcademyParams;
}): AcademyTopic[] {
  const filed = new Set<number>();

  return draft.topics.flatMap(({ courses: numbers, existing, names }) => {
    const own = numbers
      .map((number) => number - 1)
      .filter((index) => courses[index] !== undefined && !filed.has(index));

    for (const index of own) {
      filed.add(index);
    }

    const known = existing === null ? undefined : topics[existing - 1];

    const written = Object.fromEntries(
      Object.entries(names).map(([language, name]) => [language, toName(name)]),
    );

    return own.length === 0 && !known
      ? []
      : [
          {
            courses: [...new Set(own)],
            existing: known && existing !== null ? existing - 1 : null,
            names: { ...written, ...known?.names },
          },
        ];
  });
}

function countProblems({
  params: { courses, languages, topics },
  written,
}: {
  params: OrganizeAcademyParams;
  written: readonly AcademyTopic[];
}): number {
  const filed = written.flatMap((topic) => topic.courses).length;
  const added = written.filter(({ existing }) => existing === null).length;

  const unnamed = lacksNames({ languages, topics }).filter(
    (topic) => !written.some(({ existing }) => existing !== null && topics[existing] === topic),
  ).length;

  const names = languages.map((language) => ({
    language,
    lines: written.map((topic) => topic.names[language] ?? ""),
  }));

  return (
    courses.length -
    filed +
    unnamed +
    Math.max(0, topics.length + added - MAX_ACADEMY_TOPICS) +
    names.reduce(
      (sum, { language, lines }) =>
        sum +
        lines.length -
        new Set(lines.filter(Boolean)).size +
        countLinesInAnotherScript({ language, lines }),
      0,
    )
  );
}

async function draftTopics(params: OrganizeAcademyParams) {
  const {
    analytics,
    company,
    courses,
    languages,
    model = defaultModel,
    products,
    reasoning = defaultReasoning,
    topics,
    useFallback = true,
  } = params;

  const names = languages.map((language) => `${language} (${getPromptLanguageName({ language })})`);

  const systemPrompt = selectPromptVariants({
    template: promptTemplate,
    variants: {
      manyProducts: products.length > 1,
      unnamed: lacksNames({ languages, topics }).length > 0,
    },
  }).replaceAll("{{LANGUAGES}}", () => names.join(", "));

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    COURSES:
      courses
        .map(({ line, product, title }, index) => `${index + 1}. ${title} (${product})\n   ${line}`)
        .join("\n") || "There are none.",
    PRODUCTS: products.map(({ line, name }) => `- ${name}: ${line}`).join("\n"),
    TOPICS: describeTopics(topics) || "There are none yet.",
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: buildSchema(languages),
    serviceTier: taskServiceTier("organize-academy"),
    systemPrompt,
    task: "organize-academy",
    useFallback,
    userPrompt,
  });

  return {
    data: { topics: toTopics({ draft: result.output, params }) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}

/**
 * What each course is for, in the customer's words, most wanted first, and the name of each topic in a
 * language it lacks. A course it leaves out is in no topic.
 */
export function organizeAcademy(params: OrganizeAcademyParams) {
  return draftAgainWhenFlawed({
    countProblems: ({ data }: Awaited<ReturnType<typeof draftTopics>>) =>
      countProblems({ params, written: data.topics }),
    draft: () => draftTopics(params),
  });
}
