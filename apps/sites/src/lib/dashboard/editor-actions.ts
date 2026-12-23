import { type LessonEditorActions } from "@zoonk/editor/lesson/lesson-actions";
import {
  deleteExplanationsAction,
  finishChangeAction,
  publishLessonAction,
  undoChangeAction,
} from "./change-actions";
import { createDocumentUploadAction } from "./document-actions";
import { suggestLineAction } from "./line-actions";
import { addLessonPictureAction } from "./picture-actions";
import { findLessonSourcesAction } from "./source-actions";

export const CHANGE_ACTIONS = { finish: finishChangeAction, undo: undoChangeAction };

/** What the lesson editor asks of this app's server. */
export const LESSON_EDITOR_ACTIONS: LessonEditorActions = {
  ...CHANGE_ACTIONS,
  addPicture: addLessonPictureAction,
  createUpload: createDocumentUploadAction,
  deleteExplanations: deleteExplanationsAction,
  findSources: findLessonSourcesAction,
  publish: publishLessonAction,
  suggestLine: suggestLineAction,
};
