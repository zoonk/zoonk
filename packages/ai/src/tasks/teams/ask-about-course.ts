import "server-only";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { fillPromptLanguages } from "../_utils/prompt-language";
import promptTemplate from "./ask-about-course.prompt.md";
import { type TeamsTaskOptions, runTeamsTask } from "./run-teams-task";

/** Not measured on its own cases yet: see `read-document-points`. */
const CHAIN = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

const MAX_QUESTIONS = 2;
const MIN_CHOICES = 2;
const MAX_CHOICES = 3;
const QUESTION_LENGTH = 60;
const CHOICE_LENGTH = 24;

const questionSchema = z.object({
  choices: z.array(aimForCharacters(z.string(), CHOICE_LENGTH)),
  question: aimForCharacters(z.string(), QUESTION_LENGTH),
});

const schema = z.object({ questions: z.array(questionSchema) });

export type CourseQuestion = { choices: string[]; question: string };

export type AskAboutCourseParams = TeamsTaskOptions & {
  language: string;
  need: string;
  /** Every rule the documents hold about it. */
  rules: readonly string[];
};

/** At most two questions only the company can answer, about what its documents leave open. Usually none. */
export async function askAboutCourse({ language, need, rules, ...options }: AskAboutCourseParams) {
  const { output, ...run } = await runTeamsTask({
    chain: CHAIN,
    input: { NEED: need, RULES: rules.map((rule) => `- ${rule}`).join("\n") },
    options,
    schema,
    systemPrompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: undefined,
      template: promptTemplate,
    }),
    task: "ask-about-course",
  });

  const questions = output.questions.flatMap(({ choices, question }): CourseQuestion[] => {
    const lines = [...new Set(choices.map((choice) => toPlainLine(choice)).filter(Boolean))];
    const asked = toPlainLine(question);

    return asked && lines.length >= MIN_CHOICES
      ? [{ choices: lines.slice(0, MAX_CHOICES), question: asked }]
      : [];
  });

  return { ...run, data: { questions: questions.slice(0, MAX_QUESTIONS) } };
}
