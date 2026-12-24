"use server";

import { runChange } from "@/lib/run-change";
import { switchSchoolTool } from "@zoonk/core/schools/settings/change-tools";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function switchToolAction(sent: Unchecked<z.input<typeof switchSchoolTool.input>>) {
  return runChange(switchSchoolTool, sent);
}
