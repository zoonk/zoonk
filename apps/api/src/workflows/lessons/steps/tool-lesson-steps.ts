import { type PartVerdict } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type ToolLesson } from "@zoonk/ai/tasks/tool-lesson/tool-lesson-schema";
import { type LessonRun } from "@zoonk/core/library/drawings/lesson-run";
import { type ImageScope } from "@zoonk/core/library/lessons/image-scope";
import {
  type ToolWords,
  dropBrokenScreens,
  readToolWords,
  repairToolWords,
  writeToolWords,
} from "@zoonk/core/library/tool-lessons/make-tool-lesson";
import {
  listToolPictures,
  needsPictures,
  saveToolLesson,
} from "@zoonk/core/library/tool-lessons/save-tool-lesson";
import { publishBriefedLesson, reportWriting } from "./publish-briefed-lesson";
import { type LessonWriteOutcome, type WriteInput } from "./write-lesson-content-step";

export async function writeToolWordsStep(input: {
  lessonId: string;
  run: LessonRun;
  tool: string | null;
}): Promise<ToolWords> {
  "use step";

  await reportWriting(input.lessonId);
  return writeToolWords(input);
}

export async function repairToolWordsStep(input: {
  missing?: string[];
  run: LessonRun;
  words: ToolWords;
}): Promise<ToolWords> {
  "use step";
  return repairToolWords(input);
}

export async function dropBrokenScreensStep(input: {
  run: LessonRun;
  words: ToolWords;
}): Promise<ToolWords | null> {
  "use step";
  return dropBrokenScreens(input);
}

export async function readToolWordsStep(input: {
  run: LessonRun;
  words: ToolWords;
}): Promise<ToolWords> {
  "use step";
  return readToolWords(input);
}

export async function listToolPicturesStep(lesson: ToolLesson): Promise<IconNeed[]> {
  "use step";
  return listToolPictures(lesson);
}

export async function saveToolLessonStep({
  imageScope,
  input,
  lesson,
  verdicts,
  words,
}: {
  imageScope: ImageScope;
  input: WriteInput;
  lesson: ToolLesson;
  verdicts?: PartVerdict[];
  words: ToolWords;
}): Promise<LessonWriteOutcome> {
  "use step";

  return publishBriefedLesson({
    input,
    published: { imageScope: needsPictures(words) ? imageScope : null, isMarked: true },
    save: (saved) => saveToolLesson({ ...saved, lesson, words }),
    verdicts,
  });
}
