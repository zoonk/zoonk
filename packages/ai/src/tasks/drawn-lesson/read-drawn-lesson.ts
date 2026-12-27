import "server-only";
import { readProgramChanges, readWordsChanges, toBulletList } from "./answer-blocks";
import { type DrawnLesson } from "./drawn-lesson-schema";
import { type LessonReading, askLastReader } from "./read-lesson";

const MOST_FOUND = 14;

/** The last one to read a drawn lesson: returns what's wrong already solved, in its words and in its drawing. */
export async function readDrawnLesson({
  found,
  labels,
  lesson,
  program,
  sheet,
  ...reading
}: LessonReading & {
  /** What a ruler found in the drawing: words on top of each other, cut or too small. */
  found: readonly string[];
  /** What each picture on the sheet is, in order. */
  labels: readonly string[];
  lesson: DrawnLesson;
  program: string;
  sheet: Uint8Array;
}) {
  const said = labels.map((label, index) => `${String(index + 1)}. ${label}`).join("; ");

  const measured =
    found.length > 0
      ? `\n\nA ruler found this in the drawing:\n${toBulletList(found, MOST_FOUND)}`
      : "";

  const { answer, provenance } = await askLastReader({
    ...reading,
    images: [sheet],
    task: "read-drawn-lesson",
    text: `The lesson:\n\n${JSON.stringify(lesson)}\n\nIts drawing's program:\n\n\`\`\`tsx\n${program}\n\`\`\`\n\nThe sheet shows: ${said}.${measured}`,
  });

  return { drawing: readProgramChanges(answer), provenance, words: readWordsChanges(answer) };
}
