"use server";

import {
  addAttachment,
  createAttachmentUpload,
} from "@zoonk/core/brands/attachments/add-attachment";
import { dropLessonDraft } from "@zoonk/core/brands/lesson-drafts/drop-lesson-draft";
import { publishLessonDraft } from "@zoonk/core/brands/lesson-drafts/publish-lesson-draft";
import { saveLessonDraft } from "@zoonk/core/brands/lesson-drafts/save-lesson-draft";
import { startLessonDraft } from "@zoonk/core/brands/lesson-drafts/start-lesson-draft";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { showChange } from "./show-change";

export async function createAttachmentUploadAction(input: unknown) {
  return createAttachmentUpload({ input });
}

export async function addAttachmentAction(input: unknown) {
  return addAttachment({ input });
}

export async function startLessonDraftAction(input: unknown) {
  return startLessonDraft({ input });
}

/** Someone goes on writing while it saves, so the page isn't drawn again under them. */
export async function saveLessonDraftAction(input: unknown) {
  return saveLessonDraft({ input });
}

export async function publishLessonDraftAction(id: Unchecked<string>) {
  if (!isUuid(id)) {
    return { status: "notFound" as const };
  }

  const answer = await publishLessonDraft({ id });

  if (answer.status === "published" || answer.status === "changed") {
    showChange();
  }

  return answer;
}

export async function dropLessonDraftAction(id: Unchecked<string>) {
  return isUuid(id) ? dropLessonDraft({ id }) : { status: "notFound" as const };
}
