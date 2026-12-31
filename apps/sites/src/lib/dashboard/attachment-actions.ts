"use server";

import { createAttachmentUpload } from "@zoonk/core/brands/attachments/add-attachment";

/** The company comes from the page's own address, never from the browser. */
export async function createAttachmentUploadAction(input: unknown) {
  return createAttachmentUpload({ input });
}
