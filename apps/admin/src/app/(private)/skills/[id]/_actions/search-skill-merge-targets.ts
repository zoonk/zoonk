"use server";

import { searchSkillMergeTargets } from "@/data/skills/search-merge-targets";
import { assertAdmin } from "@/lib/admin-guard";
import { type TargetSearchInput, targetSearchSchema } from "@/lib/target-search-input";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function searchSkillMergeTargetsAction(input: Unchecked<TargetSearchInput>) {
  await assertAdmin();
  const parsed = targetSearchSchema.safeParse(input);
  return parsed.success ? searchSkillMergeTargets(parsed.data.recordId, parsed.data.query) : [];
}
