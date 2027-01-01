"use server";

import { askForDraft, createFramesUpload } from "@zoonk/core/brands/draft-asks/ask-for-draft";
import { askForLessons } from "@zoonk/core/brands/draft-asks/ask-for-lessons";
import { dropDraftAsk } from "@zoonk/core/brands/draft-asks/drop-draft-ask";
import { finishRecordedDraft } from "@zoonk/core/brands/draft-asks/finish-recorded-draft";
import { getDraftAsk } from "@zoonk/core/brands/draft-asks/get-draft-asks";
import { listOwnSources } from "@zoonk/core/brands/draft-asks/list-own-sources";
import { readCourseMaterial } from "@zoonk/core/brands/draft-asks/read-course-material";
import { showChange } from "@zoonk/core/cache/show-change";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

export async function createFramesUploadAction() {
  return createFramesUpload();
}

export async function askForDraftAction(input: unknown) {
  return askForDraft({ input });
}

export async function getDraftAskAction(id: Unchecked<string>) {
  return isUuid(id) ? getDraftAsk({ id }) : { status: "notFound" as const };
}

export async function finishRecordedDraftAction(input: unknown) {
  return finishRecordedDraft({ input });
}

export async function dropDraftAskAction(id: Unchecked<string>) {
  return isUuid(id) ? dropDraftAsk({ id }) : { status: "notFound" as const };
}

/** Whether what someone gave for a course is read, and the courses it holds. */
export async function readCourseMaterialAction(documentIds: unknown) {
  return readCourseMaterial({ documentIds });
}

export async function listOwnSourcesAction() {
  return listOwnSources();
}

export async function askForLessonsAction(input: unknown) {
  const answer = await askForLessons({ input });

  if (answer.status === "asked" && answer.asked > 0) {
    showChange();
  }

  return answer;
}
