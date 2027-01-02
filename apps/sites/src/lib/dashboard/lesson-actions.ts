"use server";

import { addAttachment } from "@zoonk/core/brands/attachments/add-attachment";
import { dropLessonDraft } from "@zoonk/core/brands/lesson-drafts/drop-lesson-draft";
import { publishLessonDraft } from "@zoonk/core/brands/lesson-drafts/publish-lesson-draft";
import { saveLessonDraft } from "@zoonk/core/brands/lesson-drafts/save-lesson-draft";
import { startLessonDraft } from "@zoonk/core/brands/lesson-drafts/start-lesson-draft";
import { showChange } from "@zoonk/core/cache/show-change";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

/** Someone goes on writing while it's sent, so the page isn't drawn again under them. */
export async function addLessonPictureAction(input: unknown) {
  return addAttachment({ input });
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
