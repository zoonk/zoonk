import {
  areAskedDocumentsRead,
  deleteAskedFrames,
  draftAskedLanguage,
  failDraftAsk,
  openDraftAsk,
  readAskedRecording,
  saveDraftedLanguage,
} from "@zoonk/core/brands/draft-asks/draft-work";
import {
  readAskedMaterial,
  readLessonMaterial,
} from "@zoonk/core/brands/draft-asks/read-asked-material";
import {
  saveAskedCourse,
  suggestAskedCourse,
} from "@zoonk/core/brands/draft-asks/suggest-asked-course";
import {
  saveAskedLesson,
  writeAskedLesson,
} from "@zoonk/core/brands/draft-asks/write-asked-lesson";

export async function openDraftAskStep(askId: string) {
  "use step";

  return openDraftAsk(askId);
}

export async function readAskedRecordingStep(input: Parameters<typeof readAskedRecording>[0]) {
  "use step";

  return readAskedRecording(input);
}

export async function areAskedDocumentsReadStep(askId: string) {
  "use step";

  return areAskedDocumentsRead(askId);
}

export async function readAskedMaterialStep(askId: string) {
  "use step";

  return readAskedMaterial(askId);
}

export async function readLessonMaterialStep(askId: string) {
  "use step";

  return readLessonMaterial(askId);
}

export async function writeAskedLessonStep(input: Parameters<typeof writeAskedLesson>[0]) {
  "use step";

  return writeAskedLesson(input);
}

export async function saveAskedLessonStep(input: Parameters<typeof saveAskedLesson>[0]) {
  "use step";

  await saveAskedLesson(input);
}

export async function suggestAskedCourseStep(input: Parameters<typeof suggestAskedCourse>[0]) {
  "use step";

  return suggestAskedCourse(input);
}

export async function saveAskedCourseStep(input: Parameters<typeof saveAskedCourse>[0]) {
  "use step";

  await saveAskedCourse(input);
}

export async function draftAskedLanguageStep(input: Parameters<typeof draftAskedLanguage>[0]) {
  "use step";

  return draftAskedLanguage(input);
}

export async function saveDraftedLanguageStep(input: Parameters<typeof saveDraftedLanguage>[0]) {
  "use step";

  await saveDraftedLanguage(input);
}

export async function failDraftAskStep(input: Parameters<typeof failDraftAsk>[0]) {
  "use step";

  await failDraftAsk(input);
}

export async function deleteAskedFramesStep(askId: string) {
  "use step";

  await deleteAskedFrames(askId);
}
