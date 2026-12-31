"use server";

import { addAttachment } from "@zoonk/core/brands/attachments/add-attachment";
import { dropLessonDraft } from "@zoonk/core/brands/lesson-drafts/drop-lesson-draft";
import { publishLessonDraft } from "@zoonk/core/brands/lesson-drafts/publish-lesson-draft";
import { saveLessonDraft } from "@zoonk/core/brands/lesson-drafts/save-lesson-draft";
import { startLessonDraft } from "@zoonk/core/brands/lesson-drafts/start-lesson-draft";
import { listCoverDrawings } from "@zoonk/core/brands/lessons/cover-drawing-files";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { showChange } from "./show-change";

/** Someone goes on writing while it's sent, so the page isn't drawn again under them. */
export async function addLessonPictureAction(input: unknown) {
  return addAttachment({ input });
}

/** The same for everyone, so it asks nobody who they are. */
export async function listCoverDrawingsAction() {
  return listCoverDrawings();
}

export async function startLessonDraftAction(input: unknown) {
  return startLessonDraft({ input });
}

/** Nor while it saves. */
export async function saveLessonDraftAction(input: unknown) {
  return saveLessonDraft({ input });
}

export async function publishLessonDraftAction(input: unknown) {
  const answer = await publishLessonDraft({ input });

  if (answer.status === "published" || answer.status === "changed") {
    showChange();
  }

  return answer;
}

export async function dropLessonDraftAction(id: Unchecked<string>) {
  return isUuid(id) ? dropLessonDraft({ id }) : { status: "notFound" as const };
}
