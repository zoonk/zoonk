import "server-only";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { readJson } from "./answer-blocks";
import { type LessonBrief, fillLessonPrompt, formatBrief } from "./drawn-lesson-prompt";
import promptTemplate from "./read-drawn-lesson.prompt.md";
import { type DrawnCallContext, runDrawnCall } from "./run-drawn-call";

/**
 * Not the writer's model, so it doesn't pass over its own mistakes. With it, blind readers judged the
 * lessons as true as those of a chain that cost twice as much (18 to 19, 27 Dec 2026).
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const fallbackModels = ["openai/gpt-6.1-sol"] as const;

export type LessonReading = DrawnCallContext & {
  brief: LessonBrief;
  /** The learner's own pages, when the lesson is built from them. */
  material?: string;
  /** The official documents its facts come from. */
  sources?: string;
};

/** The last one to read a lesson, whatever it's taught on: its answer, with what's wrong already solved. */
export async function askLastReader({
  brief,
  images,
  material,
  sources,
  task,
  text: lesson,
  ...context
}: LessonReading & { images?: readonly Uint8Array[]; task: string; text: string }) {
  const { provenance, text } = await runDrawnCall({
    fallbackModels,
    model: defaultModel,
    reasoning: "low",
    ...context,
    systemPrompt: fillLessonPrompt({
      brief,
      material: Boolean(material),
      template: promptTemplate,
      variants: { drawing: images !== undefined },
    }),
    task,
    turns: [
      {
        images,
        role: "user",
        text: `${formatBrief(brief)}\n${formatLessonDocuments({ material, sources })}\n${lesson}`,
      },
    ],
  });

  return { answer: readJson(text), provenance };
}
