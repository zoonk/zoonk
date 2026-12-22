"use server";

import { searchAdminRecords } from "@/data/search/search-admin-records";
import { assertAdmin } from "@/lib/admin-guard";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function searchAdminAction(query: Unchecked<string>) {
  await assertAdmin();

  if (typeof query !== "string") {
    return [];
  }

  const search = query.trim().slice(0, 100);

  if (search.length < 2) {
    return [];
  }

  return searchAdminRecords(search);
}
