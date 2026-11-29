"use server";

import {
  type AccountDataExport,
  exportCurrentUserData,
} from "@zoonk/core/users/export-current-user-data";

export async function exportAccountDataAction(): Promise<AccountDataExport | null> {
  return exportCurrentUserData();
}
