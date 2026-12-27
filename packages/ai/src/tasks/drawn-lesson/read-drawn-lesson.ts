import "server-only";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { readJson, readProgramChanges, readWordsChanges, toBulletList } from "./answer-blocks";
import { type DrawnLessonBrief, fillDrawnPrompt, formatBrief } from "./drawn-lesson-prompt";
import { type DrawnLesson } from "./drawn-lesson-schema";
import promptTemplate from "./read-drawn-lesson.prompt.md";
import { type DrawnCallContext, runDrawnCall } from "./run-drawn-call";

/**
 * Not the writer's model, so it doesn't pass over its own mistakes. With it, blind readers judged the
 * lessons as true as those of a chain that cost twice as much (18 to 19, 27 Dec 2026).
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const fallbackModels = ["openai/gpt-6.1-sol"] as const;

const MOST_FOUND = 14;

/** The last one to read a lesson: returns what's wrong already solved, in its words and in its drawing. */
export async function readDrawnLesson({
  brief,
  found,
  labels,
  lesson,
  material,
  program,
  sheet,
  sources,
  ...context
}: DrawnCallContext & {
  brief: DrawnLessonBrief;
  /** What a ruler found in the drawing: words on top of each other, cut or too small. */
  found: readonly string[];
  /** What each picture on the sheet is, in order. */
  labels: readonly string[];
  lesson: DrawnLesson;
  /** The learner's own pages, when the lesson is built from them. */
  material?: string;
  program: string;
  sheet: Uint8Array;
  /** The official documents its facts come from. */
  sources?: string;
}) {
  const said = labels.map((label, index) => `${String(index + 1)}. ${label}`).join("; ");

  const measured =
    found.length > 0
      ? `\n\nA ruler found this in the drawing:\n${toBulletList(found, MOST_FOUND)}`
      : "";

  const { provenance, text } = await runDrawnCall({
    ...context,
    fallbackModels,
    model: defaultModel,
    reasoning: "low",
    systemPrompt: fillDrawnPrompt({ brief, material: Boolean(material), template: promptTemplate }),
    task: "read-drawn-lesson",
    turns: [
      {
        images: [sheet],
        role: "user",
        text: `${formatBrief(brief)}\n${formatLessonDocuments({ material, sources })}\nThe lesson:\n\n${JSON.stringify(lesson)}\n\nIts drawing's program:\n\n\`\`\`tsx\n${program}\n\`\`\`\n\nThe sheet shows: ${said}.${measured}`,
      },
    ],
  });

  const answer = readJson(text);

  return { drawing: readProgramChanges(answer), provenance, words: readWordsChanges(answer) };
}
