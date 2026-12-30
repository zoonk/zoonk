"use client";

import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { type DraftPicture } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type dropLessonDraft } from "@zoonk/core/brands/lesson-drafts/drop-lesson-draft";
import { type saveLessonDraft } from "@zoonk/core/brands/lesson-drafts/save-lesson-draft";
import { createContext, use } from "react";
import { type ChangeActions } from "../changes/change-actions";

/** What the browser sends for one picture: the still, and the same moving without its sound. */
export type PictureFiles = {
  clip: { durationMs: number; file: Blob } | null;
  /** Made on the device, so sending it again finds the one it made. */
  id: string;
  still: File;
};

export type AttachAnswer =
  | { picture: DraftPicture; status: "added" }
  | { status: "failed" | "limited" | "subscriptionNeeded" | "tooSmall" | "unreadable" };

/** `lessonId` names the lesson on the page, which a new one has from then on. */
export type PublishDraftAnswer = PublishAnswer & { lessonId?: string };

/** What the maker asks of its app. Each is a thin call to core's function of the same job. */
export type PageLessonActions = ChangeActions & {
  /** Sends a picture from the browser straight to storage. */
  attach: (files: PictureFiles) => Promise<AttachAnswer>;
  drop: (id: string) => ReturnType<typeof dropLessonDraft>;
  publish: (id: string) => Promise<PublishDraftAnswer>;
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
