import { drawAndWriteLesson } from "./draw-lesson";
import { loadBriefedRunStep } from "./steps/briefed-lesson-steps";
import { type LessonWriteOutcome, type WriteInput } from "./steps/write-lesson-content-step";
import { translateTwin } from "./translate-lesson";
import { writeToolLesson } from "./write-tool-lesson";

/** Null for a lesson that's planned screen by screen. A drawing that fails leaves the same brief to a tool. */
export async function writeFromBrief(input: WriteInput): Promise<LessonWriteOutcome | null> {
  const said = await translateTwin(input);

  if (said) {
    return said;
  }

  const run = await loadBriefedRunStep(input);

  if (!run) {
    return null;
  }

  const making = { input, run };

  const drawn = run.writing.brief.made === "drawing" ? await drawAndWriteLesson(making) : null;
  return drawn ?? writeToolLesson(making);
}
