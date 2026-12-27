import "server-only";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type ToolLesson } from "@zoonk/ai/tasks/tool-lesson/tool-lesson-schema";
import { findPictureIds, toPictureNeeds } from "../drawings/drawing-pictures";
import { type LessonToSave, saveLessonScreens } from "../drawings/save-lesson-screens";
import { loadLessonWritingInputs } from "../lessons/_utils/lesson-writing-inputs";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import { type ToolWords } from "./make-tool-lesson";

function namedPictures({ cases, first, ideas, opening, uses }: ToolLesson): string[] {
  const rows = [...first, ...cases].flatMap((told) => told.rows ?? []);
  return [...ideas, ...opening.picture, ...uses.rows, ...rows].map(({ icon }) => icon);
}

/** Internal workflow bridge: every picture the lesson names, for its run to draw what's missing. */
export function listToolPictures(lesson: ToolLesson): IconNeed[] {
  return toPictureNeeds({ names: namedPictures(lesson) });
}

/** Whether a screen asks for a picture of its own, which only a lesson on drawing does. */
export function needsPictures({ screens }: ToolWords): boolean {
  return screens.some(
    ({ content, kind }) =>
      (kind === "explanation" && content.image) ||
      (kind === "activity" && content.template === "sketch"),
  );
}

/** Internal workflow bridge: saves a lesson that passed its checks. Null when its claim was lost. */
export async function saveToolLesson({
  lesson,
  words: { provenance, screens },
  ...saved
}: LessonToSave & { lesson: ToolLesson; words: ToolWords }): Promise<LessonCheckPlan | null> {
  const [state, ids] = await Promise.all([
    loadLessonWritingInputs(saved),
    findPictureIds(lesson.ideas.map(({ icon }) => icon)),
  ]);

  if (state.status !== "ready") {
    return null;
  }

  return saveLessonScreens({
    ...saved,
    inputs: state.inputs,
    provenance,
    screens,
    summary: {
      ideas: lesson.ideas.map(({ about, icon, label, text }) => ({
        about,
        ...(ids[icon] && { iconId: ids[icon] }),
        label,
        text,
      })),
      shape: "hub",
      what: lesson.map.what,
    },
    words: lesson,
  });
}
