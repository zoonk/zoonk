import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { deleteStoredFile } from "../../../files/delete-stored-file";
import { isUploadedPicture } from "../../_utils/uploaded-picture";

/** A picture nobody can reach anymore. A failure leaves a file with no address, never a page undone. */
export async function dropPicture(url: string | null): Promise<void> {
  if (!isUploadedPicture(url)) {
    return;
  }

  const { error } = await safeAsync(() => deleteStoredFile({ url }));

  if (error) {
    logWarning("A page picture nobody uses couldn't be deleted", error.name);
  }
}
