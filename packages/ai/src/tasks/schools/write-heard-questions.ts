import "server-only";
import { formatLocalContext } from "../_utils/language-context";
import {
  type HeardQuestions,
  type LessonPictureRequest,
  heardQuestionsSchema,
} from "./heard-questions-schema";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import promptTemplate from "./write-heard-questions.prompt.md";

/** The lesson's own writer and what backs it up: no model was compared on this yet. */
const CHAIN = ["anthropic/claude-opus-5.6", "google/gemini-4-neon"] as const;

export type WriteHeardQuestionsParams = Omit<SchoolTaskOptions, "stage"> & {
  /** What the bank asks on this skill, as it's heard. */
  asked: readonly string[];
  count: number;
  country: string | null;
  lesson: { lines: readonly string[]; title: string };
  pictures: readonly LessonPictureRequest[];
  skill: { description: string; name: string };
};

function toList(lines: readonly string[]): string {
  return lines.length > 0 ? lines.map((line) => `- ${line}`).join("\n") : "nothing yet";
}

function formatPicture({ counted, prompt }: LessonPictureRequest, index: number): string {
  const things = counted ? ` (counted: "${counted.look}", ${counted.groups.join(" and ")})` : "";
  return `${index + 1}. ${prompt}${things}`;
}

/** More questions like those of a lesson that's heard, with its pictures, in one call. */
export function writeHeardQuestions(params: WriteHeardQuestionsParams) {
  const { asked, count, country, language, lesson, pictures, skill } = params;
  const stage = "firstReaders" as const;

  return runSchoolTask<HeardQuestions>({
    analytics: params.analytics,
    chain: CHAIN,
    language,
    model: params.model,
    reasoning: params.reasoning,
    schema: heardQuestionsSchema,
    stage,
    task: "write-heard-questions",
    template: promptTemplate,
    useFallback: params.useFallback,
    userPrompt: [
      `SKILL: ${skill.name}\nSKILL_DESCRIPTION: ${skill.description}\nCOUNT: ${count}`,
      `LESSON: ${lesson.title}\n${toList(lesson.lines)}`,
      `PICTURES:\n${pictures.map((picture, index) => formatPicture(picture, index)).join("\n")}`,
      `ALREADY_ASKED:\n${toList(asked)}`,
      formatLocalContext({ country, language, stage }),
    ].join("\n\n"),
  });
}
