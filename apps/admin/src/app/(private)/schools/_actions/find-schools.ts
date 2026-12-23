"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { type SchoolToOpen, findSchoolsToOpen } from "@zoonk/core/schools/staff/open-customer";
import { type Unchecked } from "@zoonk/utils/unchecked";

const LONGEST = 100;

export async function findSchoolsAction(typed: Unchecked<string>): Promise<SchoolToOpen[]> {
  await assertAdmin();
  return typeof typed === "string" ? findSchoolsToOpen(typed.slice(0, LONGEST)) : [];
}
