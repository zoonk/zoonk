import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./skill-lesson-order.prompt.md";

/**
 * An order is written once per skill and every plan reuses it, so a miss lasts. On 9 cases (27 Dec
 * 2026) Sonnet 5.6 passed all 45 runs at $4.40/1k and 3.2 s p95. Haiku 5.5 missed 3 of 45 at
 * $0.52/1k, once keeping a comparison of two models and leaving both models out; Luna missed 4 of
 * 27, and Flash Lite 9 of 27, grammar for a reading skill included.
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const fallbackModels = ["anthropic/claude-haiku-5.5", "openai/gpt-6-luna"] as const;

const schema = z.object({ order: z.array(z.number()) });

type SkillLesson = { canDo: string; id: string; title: string };

export type SkillLessonOrderParams = {
  language: string;
  skill: { description: string; name: string };
  /** The chapters linked to the skill, in the course's order, with the lessons it counts. */
  chapters: { lessons: SkillLesson[]; title: string }[];
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatChapters(chapters: SkillLessonOrderParams["chapters"]): string {
  const numbers = new Map(
    chapters.flatMap((chapter) => chapter.lessons).map((lesson, index) => [lesson, index + 1]),
  );

  return chapters
    .map(
      (chapter) =>
        `## ${chapter.title}\n${chapter.lessons
          .map((lesson) => `${numbers.get(lesson)}. ${lesson.title}: ${lesson.canDo}`)
          .join("\n")}`,
    )
    .join("\n\n");
}

/** Every lesson once: one the answer repeats counts where it first came, and one it left out comes last. */
function toOrder({
  order,
  lessons,
}: {
  order: readonly number[];
  lessons: readonly SkillLesson[];
}) {
  const ranked = order.flatMap((number) => lessons[number - 1] ?? []);
  return [...new Set([...ranked, ...lessons].map((lesson) => lesson.id))];
}

export async function orderSkillLessons({
  analytics,
  chapters,
  language,
  model = defaultModel,
  reasoning,
  serviceTier,
  skill,
  useFallback = true,
}: SkillLessonOrderParams) {
  const userPrompt = `
LANGUAGE: ${getPromptLanguageName({ language })}
SKILL: ${skill.name}. ${skill.description}
LESSONS:
${formatChapters(chapters)}
`;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "skill-lesson-order",
    useFallback,
    userPrompt,
  });

  return {
    data: toOrder({
      lessons: chapters.flatMap((chapter) => chapter.lessons),
      order: result.output.order,
    }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
