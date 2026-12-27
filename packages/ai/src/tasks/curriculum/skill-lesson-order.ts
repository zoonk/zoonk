import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./skill-lesson-order.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite", "anthropic/claude-sonnet-5.6"] as const;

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
  return [...new Set([...ranked, ...lessons])].map((lesson) => lesson.id);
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
