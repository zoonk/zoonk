"use server";

import { askForDraft, createRecordingUpload } from "@zoonk/core/brands/draft-asks/ask-for-draft";
import { dropDraftAsk } from "@zoonk/core/brands/draft-asks/drop-draft-ask";
import { finishRecordedDraft } from "@zoonk/core/brands/draft-asks/finish-recorded-draft";
import { getDraftAsk } from "@zoonk/core/brands/draft-asks/get-draft-asks";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

export async function createRecordingUploadAction(input: unknown) {
  return createRecordingUpload({ input });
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
