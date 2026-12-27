import "server-only";
import { readWordsChanges } from "../drawn-lesson/answer-blocks";
import { type LessonReading, askLastReader } from "../drawn-lesson/read-lesson";
import { type ToolLesson } from "./tool-lesson-schema";

/** The last one to read a lesson on a tool: returns what's wrong already solved. */
export async function readToolLesson({
  lesson,
  ...reading
}: LessonReading & { lesson: ToolLesson }) {
  const { answer, provenance } = await askLastReader({
    ...reading,
    task: "read-tool-lesson",
    text: `The lesson:\n\n${JSON.stringify(lesson)}`,
  });

  return { provenance, words: readWordsChanges(answer) };
}
