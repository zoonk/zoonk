import { genericValue } from "./generic-output";
import { languageLessonRenderer } from "./language-lesson-output";
import { lessonRenderer } from "./lesson-output";
import { levelTestRenderer } from "./level-test-output";
import { type OutputRenderer } from "./output-renderer";

/** Any task without its own drawing: the output's fields as labeled text. */
export const genericRenderer: OutputRenderer = {
  sections: ({ output }) => [{ body: genericValue(output), label: "The answer" }],
};

const RENDERERS: Record<string, OutputRenderer> = {
  "language-lesson": languageLessonRenderer,
  "lesson-writer": lessonRenderer,
  "level-test-bank": levelTestRenderer,
  "level-test-confirmations": levelTestRenderer,
};

export function rendererFor(taskId: string): OutputRenderer {
  return RENDERERS[taskId] ?? genericRenderer;
}
