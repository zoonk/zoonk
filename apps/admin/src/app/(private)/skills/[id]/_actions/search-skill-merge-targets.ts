"use server";

import { searchSkillMergeTargets } from "@/data/skills/search-merge-targets";
import { assertAdmin } from "@/lib/admin-guard";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const searchSchema = z.object({
  duplicateId: uuidSchema(),
  query: z
    .string()
    .transform((query) => query.trim().slice(0, 100))
    .pipe(z.string().min(2)),
});

export async function searchSkillMergeTargetsAction(
  input: Unchecked<{ duplicateId: string; query: string }>,
) {
  await assertAdmin();
  const parsed = searchSchema.safeParse(input);
  return parsed.success ? searchSkillMergeTargets(parsed.data.duplicateId, parsed.data.query) : [];
}
