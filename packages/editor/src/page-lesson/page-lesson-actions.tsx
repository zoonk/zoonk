"use client";

import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { type DraftPicture } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type publishLessonDraft } from "@zoonk/core/brands/lesson-drafts/publish-lesson-draft";
import { type saveLessonDraft } from "@zoonk/core/brands/lesson-drafts/save-lesson-draft";
import { type NamedDrawing } from "@zoonk/core/brands/lessons/cover-drawing-files";
import { createContext, use } from "react";
import { type ChangeActions } from "../changes/change-actions";

export type PictureFiles = {
  clip: { durationMs: number; file: Blob } | null;
  /** Made on the device, so sending it again finds the one it made. */
  id: string;
  still: File;
};

export type AttachAnswer =
  | { picture: DraftPicture; status: "added" }
  | { status: "failed" | "limited" | "subscriptionNeeded" | "tooSmall" | "unreadable" };

type PublishDraftAnswer = PublishAnswer & { lessonId?: string };

export type PageLessonActions = ChangeActions & {
  attach: (files: PictureFiles) => Promise<AttachAnswer>;
  listDrawings: () => Promise<readonly NamedDrawing[]>;
  publish: (
    input: Parameters<typeof publishLessonDraft>[0]["input"],
  ) => Promise<PublishDraftAnswer>;
  save: (
    input: Parameters<typeof saveLessonDraft>[0]["input"],
  ) => ReturnType<typeof saveLessonDraft>;
};

export const PageLessonActionsContext = createContext<PageLessonActions | null>(null);

export function usePageLessonActions(): PageLessonActions {
  const actions = use(PageLessonActionsContext);

  if (!actions) {
    throw new Error("The lesson maker needs its app's actions");
  }

  return actions;
}
