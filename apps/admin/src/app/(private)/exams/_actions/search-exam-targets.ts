"use server";

import { searchExamTargets } from "@/data/exams/search-exam-targets";
import { assertAdmin } from "@/lib/admin-guard";
import { type TargetSearchInput, targetSearchSchema } from "@/lib/target-search-input";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function searchExamTargetsAction(input: Unchecked<TargetSearchInput>) {
  await assertAdmin();
  const parsed = targetSearchSchema.safeParse(input);
  return parsed.success ? searchExamTargets(parsed.data.recordId, parsed.data.query) : [];
}
