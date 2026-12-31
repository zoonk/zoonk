import "server-only";
import { type LessonEditorActions } from "@zoonk/editor/lesson/lesson-actions";
import {
  addPictureAction,
  createUploadAction,
  deleteExplanationsAction,
  findSourcesAction,
  finishChangeAction,
  publishDrawnAction,
  publishLessonAction,
  suggestLineAction,
  undoChangeAction,
} from "./actions/lesson-actions";

export function getLessonEditorActions(organizationId: string): LessonEditorActions {
  return {
    addPicture: addPictureAction.bind(null, organizationId),
    createUpload: createUploadAction.bind(null, organizationId),
    deleteExplanations: deleteExplanationsAction.bind(null, organizationId),
    findSources: findSourcesAction.bind(null, organizationId),
    finish: finishChangeAction.bind(null, organizationId),
    publish: publishLessonAction.bind(null, organizationId),
    publishDrawn: publishDrawnAction.bind(null, organizationId),
    suggestLine: suggestLineAction.bind(null, organizationId),
    undo: undoChangeAction.bind(null, organizationId),
  };
}
