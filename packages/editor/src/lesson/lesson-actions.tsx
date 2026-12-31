"use client";

import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { type addLessonPicture } from "@zoonk/core/brands/courses/add-lesson-picture";
import {
  type DrawnAnswer,
  type DrawnEditsInput,
} from "@zoonk/core/brands/courses/drawn-edits-contract";
import { type findLessonSources } from "@zoonk/core/brands/courses/find-lesson-sources";
import { type LessonDraft } from "@zoonk/core/brands/courses/lesson-draft-contract";
import { type LineAsk, type suggestLine } from "@zoonk/core/brands/courses/suggest-line";
import { type createDocumentUpload } from "@zoonk/core/brands/documents/add-brand-document";
import { createContext, use } from "react";
import { type ChangeActions } from "../changes/change-actions";

/**
 * What the editor asks of its app's server. Each is a Server Action over core's function of the same
 * job, which reads whose lesson it is from the request.
 */
export type LessonEditorActions = ChangeActions & {
  addPicture: (picture: {
    lessonId: string;
    pathname: string;
  }) => ReturnType<typeof addLessonPicture>;
  /** Where the browser sends a picture straight to storage. */
  createUpload: (
    fileName: string,
  ) => Promise<Awaited<ReturnType<typeof createDocumentUpload>> | { status: "invalid" }>;
  /** Deletes what our AI explained on a screen or a practice question for answers people typed. */
  deleteExplanations: (placeId: string) => Promise<PublishAnswer>;
  findSources: (lessonId: string, words: string) => ReturnType<typeof findLessonSources>;
  publish: (draft: LessonDraft) => Promise<PublishAnswer>;
  /** Only where lessons are on drawings: publishes the words somebody changed on one. */
  publishDrawn?: (edits: DrawnEditsInput) => Promise<DrawnAnswer>;
  suggestLine: (ask: LineAsk) => ReturnType<typeof suggestLine>;
};

export const LessonActionsContext = createContext<LessonEditorActions | null>(null);

export function useLessonActions(): LessonEditorActions {
  const actions = use(LessonActionsContext);

  if (!actions) {
    throw new Error("The lesson editor needs its app's actions");
  }

  return actions;
}
