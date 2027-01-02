"use server";

import { runChange } from "@/lib/run-change";
import { forgetChildNow, forgetChildRecords } from "@zoonk/core/schools/data/forget-child";
import { endHold, holdRecords } from "@zoonk/core/schools/data/hold-records";
import { mayTakeRecords } from "@zoonk/core/schools/data/take-records";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const whoseSchema = z.union([
  z.strictObject({ personId: uuidSchema() }),
  z.strictObject({ schoolId: uuidSchema() }),
]);

/** Whether they may download these records now, which asks for the second step while a page still can. */
export async function askToTakeAction(whose: Unchecked<z.input<typeof whoseSchema>>) {
  const parsed = whoseSchema.safeParse(whose);
  return parsed.success ? mayTakeRecords(parsed.data) : { status: "invalid" as const };
}

export async function holdRecordsAction(sent: Unchecked<z.input<typeof holdRecords.input>>) {
  return runChange(holdRecords, sent);
}

export async function endHoldAction(sent: Unchecked<z.input<typeof endHold.input>>) {
  return runChange(endHold, sent);
}

export async function forgetChildAction(sent: Unchecked<z.input<typeof forgetChildRecords.input>>) {
  const parsed = forgetChildRecords.input.safeParse(sent);
  return parsed.success ? forgetChildNow(parsed.data) : { status: "invalid" as const };
}
