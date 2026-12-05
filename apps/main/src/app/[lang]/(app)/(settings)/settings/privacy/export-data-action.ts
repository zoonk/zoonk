"use server";

import { exportCurrentUserData } from "@zoonk/core/users/export-current-user-data";
import { MAIN_URL } from "@zoonk/utils/url";
import { OWN_FILES_WEB_PATH, toOwnFileUrl, withFileUrls } from "@zoonk/utils/user-blobs";

/**
 * A downloaded file has no page around it, so each private file names Main's owner file route in
 * full, which opens with the learner's session.
 */
function toExportedFileUrl(url: string): string {
  return new URL(toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url }), MAIN_URL).toString();
}

export async function exportAccountDataAction(): Promise<unknown> {
  const exported = await exportCurrentUserData();
  return exported && withFileUrls(exported, toExportedFileUrl);
}
