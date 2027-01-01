import "server-only";
import { type ContentPlace } from "@zoonk/utils/content-place";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { formatLocalContext } from "../_utils/language-context";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import pictures from "../drawn-lesson/pictures.prompt.md";
import {
  type CoverLesson,
  normalizeLessonCovers,
  pickCoursePicture,
} from "./_utils/normalize-lesson-covers";
import promptTemplate from "./lesson-covers.prompt.md";

/**
 * Blind readers from two families picked Sonnet 5.6 at low over the far cheaper Haiku 5.5 at medium
 * in most cases, for plainer and truer scenes (`comparisons/lesson-covers/sonnet-5-6-low`). Luna
 * ran long and lectured. Terra with its reasoning off is right but flat, so it only stands in.
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "none" }] as const;

const template = promptTemplate.replace("{{PICTURES}}", () => pictures.trim());

/** The most lessons one stage of a learner's path holds, whichever lesson it starts at. */
const SET_LESSONS = 4;

const chapterSchema = z.object({
  covers: z.array(z.object({ lesson: z.int(), line: z.string(), pictures: z.array(z.string()) })),
  sets: z.array(z.object({ from: z.int(), title: z.string() })),
});

const teamSchema = chapterSchema.extend({ course: z.array(z.string()) });

export type LessonCoversParams = {
  /** A company's course for its own people, which gets a picture of its own too. */
  forTeam?: boolean;
  chapterTitle: string;
  courseTitle: string;
  /** The country the course is set in; null is the language's own. */
  country: string | null;
  /** The pictures that can be shown; every name in the list without it. */
  drawn?: ReadonlySet<string>;
  language: string;
  /** In the chapter's order. */
  lessons: readonly (CoverLesson & { description: string })[];
  practitioner?: boolean;
  targetLanguage?: string | null;
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function buildSystemPrompt({
  country,
  forTeam,
  language,
  practitioner,
  targetLanguage,
}: LessonCoversParams): string {
  return fillPromptLanguages({
    learnerLanguage: language,
    learnerRegion: country,
    targetLanguage: targetLanguage ?? undefined,
    template: selectPromptVariants({
      template,
      variants: {
        languageCourse: Boolean(targetLanguage),
        practitioner: Boolean(practitioner),
        team: Boolean(forTeam),
      },
    }),
  });
}

/** Japanese and Korean say as much in about half the characters, each about twice as wide. */
const COMPACT_LANGUAGES: ReadonlySet<string> = new Set(["ja", "ko"]);

function formatLineLength(language: string): string {
  return COMPACT_LANGUAGES.has(language) ? "20 to 36 characters" : "45 to 85 characters";
}

function formatSets(lessons: LessonCoversParams["lessons"]): string {
  return lessons
    .map((_, index) => {
      const titles = lessons.slice(index, index + SET_LESSONS).map((lesson) => lesson.title);
      return `- from ${index + 1}: ${titles.join(" | ")}`;
    })
    .join("\n");
}

function buildUserPrompt(params: LessonCoversParams): string {
  const place: ContentPlace = {
    country: params.country,
    language: params.language,
    targetLanguage: params.targetLanguage,
  };

  const lessons = params.lessons.map(
    ({ description, title }, index) => `${index + 1}. ${title}: ${description}`,
  );

  return `
LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}
LINE_LENGTH: ${formatLineLength(params.language)}
${formatLocalContext({ ...place, firstNames: false })}
COURSE: ${params.courseTitle}
CHAPTER: ${params.chapterTitle}
LESSONS:
${lessons.join("\n")}
SETS:
${formatSets(params.lessons)}
`;
}

/**
 * What each lesson's cover shows beside its title, in the lessons' order. A chapter's titles can
 * come from one learner's own material, so the prompt keeps the no-training filter.
 */
export async function generateLessonCovers(params: LessonCoversParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    useFallback = true,
  } = params;

  const systemPrompt = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema: params.forTeam ? teamSchema : chapterSchema,
    serviceTier: taskServiceTier("lesson-covers"),
    systemPrompt,
    task: "lesson-covers",
    useFallback,
    userPrompt,
  });

  const data = normalizeLessonCovers({
    chapterTitle: params.chapterTitle,
    drawn: params.drawn,
    lessons: params.lessons,
    raw: result.output,
  });

  const course = teamSchema.safeParse(result.output).data?.course ?? [];

  return {
    coursePicture: pickCoursePicture({ covers: data, drawn: params.drawn, names: course }),
    data,
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
