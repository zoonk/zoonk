import "server-only";
import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { splitTargetLanguage } from "@zoonk/utils/language-regions";
import {
  LANGUAGE_CODE_PATTERN,
  getBaseLanguage,
  isTTSSupportedLanguage,
} from "@zoonk/utils/languages";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { formatLocalContext } from "../_utils/language-context";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { getVerbForm } from "../_utils/verb-form";
import promptTemplate from "./course-details.prompt.md";

/**
 * On 15 cases (8 Nov 2026, rescored 9 Nov without length caps), Luna scored 9.12 (EN 9.29, PT 9.15)
 * at $0.87/1k pages and Haiku 5.5 8.88 at $1.38/1k; Flash Lite (8.39) promised a passing score and
 * said contract disputes need no professional advice.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

/** `exams` is set by the course's format, never by a model. */
const SUBJECT_CATEGORIES = COURSE_CATEGORIES.filter((category) => category !== "exams");

const template = promptTemplate.replace("{{CATEGORIES}}", () => SUBJECT_CATEGORIES.join(", "));

export const PAGE_LIST_ITEMS = { audience: 3, outcomes: 4 } as const;

/** Google shows about 60 characters of a title, after which the page adds a year and our name. */
const SEARCH_TITLE_CHARACTERS = 50;

const SEARCH_DESCRIPTION_CHARACTERS = 135;

const MAX_CATEGORIES = 2;

/** List items are phrases, so a model's closing period goes. */
const FINAL_PERIOD = /\.$/u;

const schema = z.object({
  audience: z.array(z.string()),
  categories: z.array(z.enum(SUBJECT_CATEGORIES)),
  description: z.string(),
  foreignLanguage: z.string().nullable(),
  outcomes: z.array(z.string()),
  searchDescription: aimForCharacters(z.string(), SEARCH_DESCRIPTION_CHARACTERS),
  searchTitle: aimForCharacters(z.string(), SEARCH_TITLE_CHARACTERS),
  valueProposition: z.string(),
});

type RawCourseDetails = z.infer<typeof schema>;

/** `landingPage` is stored as it is here. */
export type CourseDetails = {
  categories: (typeof SUBJECT_CATEGORIES)[number][];
  description: string;
  /** The foreign language the course teaches, whole or in part; null for every other course. */
  foreignLanguage: string | null;
  landingPage: {
    audience: string[];
    outcomes: string[];
    /** The page's title and description in search results; null when the model left one out. */
    search: { description: string; title: string } | null;
    valueProposition: string;
  };
};

type DetailsChapter = { description: string; level: string; title: string };

export type CourseDetailsParams = {
  practitioner?: boolean;
  courseTitle: string;
  language: string;
  /** The country the course is set in; null is the language's own. */
  country: string | null;
  targetLanguage?: string | null;
  chapters: DetailsChapter[];
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatChapters(chapters: readonly DetailsChapter[]): string {
  return chapters.length === 0
    ? "none"
    : chapters
        .map((chapter) => `\n- [${chapter.level}] ${chapter.title}: ${chapter.description}`)
        .join("");
}

function buildSystemPrompt({
  country,
  language,
  practitioner,
  targetLanguage,
}: CourseDetailsParams): string {
  return fillPromptLanguages({
    learnerLanguage: language,
    learnerRegion: country,
    targetLanguage: targetLanguage ?? undefined,
    template: selectPromptVariants({
      template,
      variants: {
        generalCourse: !targetLanguage,
        languageCourse: Boolean(targetLanguage),
        practitioner: Boolean(practitioner),
      },
    }),
  });
}

function buildUserPrompt(params: CourseDetailsParams): string {
  const targetLanguage = params.targetLanguage
    ? getPromptLanguageName({ language: params.targetLanguage, userLanguage: params.language })
    : "none";

  return `
    LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}
    VERB_FORM: ${getVerbForm(params.language)}
    COURSE_TITLE: ${params.courseTitle}
    TARGET_LANGUAGE: ${targetLanguage}
    CHAPTERS: ${formatChapters(params.chapters)}

${formatLocalContext({ country: params.country, language: params.language, targetLanguage: params.targetLanguage })}
  `;
}

function cleanList({ items, max }: { items: readonly string[]; max: number }): string[] {
  const trimmed = items.map((item) => item.trim().replace(FINAL_PERIOD, "")).filter(Boolean);
  const keys = trimmed.map((item) => normalizeString(item));

  return trimmed.filter((_, index) => keys.indexOf(keys[index] ?? "") === index).slice(0, max);
}

/**
 * Null for the language the course is written in, which a school teaches as a subject too, and for
 * one with no voice, such as a sign language (`ase`), which no language course could teach.
 */
function cleanForeignLanguage({
  code,
  language,
}: {
  code: string | null;
  language: string;
}): string | null {
  const tag = code?.trim() ?? "";

  if (!LANGUAGE_CODE_PATTERN.test(tag)) {
    return null;
  }

  const { targetLanguage } = splitTargetLanguage(tag);

  const isOwn = getBaseLanguage(targetLanguage) === getBaseLanguage(language);

  return isOwn || !isTTSSupportedLanguage(targetLanguage) ? null : targetLanguage;
}

function normalizeCourseDetails({
  language,
  raw,
}: {
  language: string;
  raw: RawCourseDetails;
}): CourseDetails {
  const foreignLanguage = cleanForeignLanguage({ code: raw.foreignLanguage, language });
  const searchTitle = raw.searchTitle.trim().replace(FINAL_PERIOD, "");
  const searchDescription = raw.searchDescription.trim();
  const teachesLanguage = foreignLanguage !== null || raw.categories.includes("languages");

  return {
    categories: teachesLanguage
      ? ["languages"]
      : [...new Set(raw.categories)].slice(0, MAX_CATEGORIES),
    description: raw.description.trim(),
    foreignLanguage,
    landingPage: {
      audience: cleanList({ items: raw.audience, max: PAGE_LIST_ITEMS.audience }),
      outcomes: cleanList({ items: raw.outcomes, max: PAGE_LIST_ITEMS.outcomes }),
      search:
        searchTitle && searchDescription
          ? { description: searchDescription, title: searchTitle }
          : null,
      valueProposition: raw.valueProposition.trim(),
    },
  };
}

export async function generateCourseDetails(params: CourseDetailsParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;
  const systemPrompt = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("course-details"),
    systemPrompt,
    task: "course-details",
    useFallback,
    userPrompt,
  });

  const data = normalizeCourseDetails({ language: params.language, raw: result.output });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
