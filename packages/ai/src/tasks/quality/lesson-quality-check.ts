import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { type ReadingWord, formatReadingWords } from "../language/alphabet-lesson";
import {
  type LessonWritingContext,
  formatLesson,
  formatLessonPlan,
} from "../lesson-writer/format-lesson-plan";
import { type LessonMap } from "../lesson-writer/written-lesson-schema";
import { getLessonCheckModels } from "./lesson-check-models";
import { lessonIssuesSchema, toLessonIssue } from "./lesson-issues";
import promptTemplate from "./lesson-quality-check.prompt.md";

export { type LessonQualityIssue } from "./lesson-issues";

type ReviewedLesson = { screens: { kind: string; content: unknown }[]; summary: LessonMap | null };

export type CheckLessonQualityParams = LessonWritingContext & {
  /** A reading lesson: letter cards instead of planned screens, for the words its chapter taught. */
  alphabet?: { words: readonly ReadingWord[] };
  lesson: ReviewedLesson;
  writerModel: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

const practiceReview = z.object({
  advice: z.string().trim().min(1).nullable(),
  grading: z.string().trim().min(1).nullable(),
  instructions: z.string().trim().min(1).nullable(),
  screen: z.number().int(),
  work: z.string().trim().min(1).nullable(),
});

const withPractices = lessonIssuesSchema.extend({ practices: z.array(practiceReview) });

function practiceIssues({
  lesson,
  practices,
}: {
  lesson: ReviewedLesson;
  practices: z.infer<typeof practiceReview>[];
}) {
  return lesson.screens.flatMap(({ kind }, screen) => {
    if (kind !== "activity") {
      return [];
    }

    const matches = practices.filter((entry) => entry.screen === screen + 1);
    const [review] = matches;

    if (!review || matches.length !== 1) {
      return [
        { fix: "Review the practice once.", problem: "The practice has no unique review.", screen },
      ];
    }

    const questions = ["work", "instructions", "advice", "grading"] as const;

    return questions.flatMap((question) => {
      const problem = review[question];

      return problem
        ? [
            {
              fix: "Correct the cited failure in the phase where it occurs.",
              practice: question,
              problem,
              screen,
            },
          ]
        : [];
    });
  });
}

export async function checkLessonQuality(params: CheckLessonQualityParams) {
  const { analytics, lesson, reasoning, serviceTier, useFallback = true } = params;

  const models = getLessonCheckModels({
    kind: params.alphabet ? "alphabet" : "written",
    writerModel: params.writerModel,
  });

  const model = params.model ?? models.model;

  const practice = lesson.screens.some((screen) => screen.kind === "activity");

  const hasTemplate = (template: string) =>
    lesson.screens.some(
      ({ kind, content }) =>
        kind === "activity" && isJsonObject(content) && content.template === template,
    );

  const systemPrompt = selectPromptVariants({
    template: promptTemplate,
    variants: {
      alphabet: Boolean(params.alphabet),
      data: Boolean(params.data?.length),
      drawnPractice: lesson.screens.some(
        ({ kind, content }) =>
          kind === "activity" &&
          isJsonObject(content) &&
          content.template === "formulaModel" &&
          isJsonObject(content.fields) &&
          Boolean(content.fields.shapes),
      ),
      practice,
      practitioner: Boolean(params.practitioner),
      speak: hasTemplate("speak"),
      test: Boolean(params.courseLessons),
    },
  });

  const userPrompt = `${formatLessonPlan(params)}
${params.alphabet ? `${formatReadingWords(params.alphabet.words)}\n\n` : ""}LESSON:
${formatLesson(lesson)}
`;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels: models.fallbackModels,
    libraryInput: !params.lens?.length && !params.material,
    model,
    reasoning,
    schema: practice ? withPractices : lessonIssuesSchema,
    serviceTier,
    systemPrompt,
    task: "lesson-quality-check",
    useFallback,
    userPrompt,
  });

  const issues = result.output.issues.map((issue) =>
    toLessonIssue({ issue, screenCount: lesson.screens.length }),
  );

  if (practice) {
    const { practices } = withPractices.parse(result.output);
    issues.push(...practiceIssues({ lesson, practices }));
  }

  return { data: { issues }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
