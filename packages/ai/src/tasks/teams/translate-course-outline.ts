import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { type HouseWords, hasHouseWords, toHouseWordsInput } from "../_utils/house-words";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { getVerbForm } from "../_utils/verb-form";
import { type TeamsTaskOptions, runTeamsTask } from "./run-teams-task";
import promptTemplate from "./translate-course-outline.prompt.md";

/** Not measured on its own cases yet: see `read-document-points`. */
const CHAIN = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

const lineSchema = z.object({ canDo: z.string(), description: z.string(), title: z.string() });

const schema = z.object({
  description: z.string(),
  lessons: z.array(lineSchema),
  title: z.string(),
});

export type OutlineLesson = z.infer<typeof lineSchema>;

export type TranslateCourseOutlineParams = TeamsTaskOptions & {
  description: string;
  /** The words that company uses and avoids. */
  houseWords?: HouseWords;
  language: string;
  lessons: readonly OutlineLesson[];
  title: string;
};

function toLines({ canDo, description, title }: OutlineLesson): OutlineLesson {
  return {
    canDo: toPlainLine(canDo),
    description: toPlainLine(description),
    title: toPlainLine(title),
  };
}

/** The same course, lesson for lesson, in one more language. Its screens are then written from the first one's. */
export async function translateCourseOutline({
  description,
  houseWords,
  language,
  lessons,
  title,
  ...options
}: TranslateCourseOutlineParams) {
  const { output, ...run } = await runTeamsTask({
    chain: CHAIN,
    input: {
      COURSE: `${title}\n${description}`,
      LESSONS: lessons
        .map(
          (lesson, index) =>
            `${index + 1}. ${lesson.title}\n   ${lesson.description}\n   Can do: ${lesson.canDo}`,
        )
        .join("\n"),
      ...toHouseWordsInput(houseWords),
    },
    options,
    schema,
    systemPrompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: undefined,
      template: selectPromptVariants({
        template: promptTemplate,
        variants: { houseWords: hasHouseWords(houseWords) },
      }),
    }).replaceAll("{{VERB_FORM}}", getVerbForm(language)),
    task: "translate-course-outline",
  });

  if (output.lessons.length !== lessons.length) {
    throw new Error("The course came back with another number of lessons.");
  }

  return {
    ...run,
    data: {
      description: toPlainLine(output.description),
      lessons: output.lessons.map((lesson) => toLines(lesson)),
      title: toPlainLine(output.title),
    },
  };
}
