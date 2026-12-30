"use server";

import {
  addAttachment,
  createAttachmentUpload,
} from "@zoonk/core/brands/attachments/add-attachment";
import { showChange } from "./show-change";

/** The company comes from the page's own address, never from the browser. */
export async function createAttachmentUploadAction(input: unknown) {
  return createAttachmentUpload({ input });
}

export async function addAttachmentAction(input: unknown) {
  const answer = await addAttachment({ input });

  if (answer.status === "added") {
    showChange();
  }

  return answer;
}
