import "server-only";
import { type BrandAttachment } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { deleteUploadedBlob } from "../../../library/sources/upload-blob";

/** Nothing opens these files anymore, so one that stays is reported, never undone. */
export async function deleteAttachmentFiles(
  attachments: readonly Pick<BrandAttachment, "clipUrl" | "url">[],
): Promise<void> {
  await Promise.all(
    attachments
      .flatMap(({ clipUrl, url }) => (clipUrl ? [url, clipUrl] : [url]))
      .map(async (file) => {
        const { error } = await safeAsync(() => deleteUploadedBlob(file));

        if (error) {
          reportFailure("A company's private picture stayed after it was deleted", { error });
        }
      }),
  );
}
