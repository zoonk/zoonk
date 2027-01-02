"use server";

import {
  type agreeToLetStudentsIn,
  nameColleague,
  sayWhereYouTeach,
} from "@zoonk/core/schools/alone/ask-admission";
import { askAnotherColleague } from "@zoonk/core/schools/alone/ask-colleague-again";
import {
  type ColleagueAsk,
  seeColleagueAsk,
  stopAnswering,
} from "@zoonk/core/schools/alone/colleague";
import { askSchoolEmailCode, proveSchoolEmail } from "@zoonk/core/schools/alone/prove-school-email";
import {
  askColleagueAgain,
  askToLetStudentsIn,
} from "@zoonk/core/schools/alone/write-to-colleague";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { runChange } from "./run-change";

const MAX_TEXT = 200;
const INVALID = { status: "invalid" } as const;

const typedSchema = z.strictObject({ email: z.string().max(MAX_TEXT), schoolId: uuidSchema() });
const provedSchema = typedSchema.extend({ code: z.string().max(MAX_TEXT) });

export async function sayWhereYouTeachAction(
  input: Unchecked<z.input<typeof sayWhereYouTeach.input>>,
) {
  return runChange(sayWhereYouTeach, input);
}

export async function askSchoolEmailCodeAction(input: Unchecked<z.input<typeof typedSchema>>) {
  const parsed = typedSchema.safeParse(input);
  return parsed.success ? askSchoolEmailCode(parsed.data) : INVALID;
}

export async function proveSchoolEmailAction(input: Unchecked<z.input<typeof provedSchema>>) {
  const parsed = provedSchema.safeParse(input);
  return parsed.success ? proveSchoolEmail(parsed.data) : INVALID;
}

export async function nameColleagueAction(input: Unchecked<z.input<typeof nameColleague.input>>) {
  return runChange(nameColleague, input);
}

export async function agreeToLetStudentsInAction(
  input: Unchecked<z.input<typeof agreeToLetStudentsIn.input>>,
) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability checks every field itself.
  return askToLetStudentsIn(input as z.input<typeof agreeToLetStudentsIn.input>);
}

export async function askColleagueAgainAction(schoolId: Unchecked<string>) {
  const parsed = uuidSchema().safeParse(schoolId);
  return parsed.success ? askColleagueAgain(parsed.data) : INVALID;
}

export async function askAnotherColleagueAction(schoolId: Unchecked<string>) {
  return runChange(askAnotherColleague, { schoolId });
}

export async function stopAnsweringAction(schoolId: Unchecked<string>) {
  return runChange(stopAnswering, { schoolId });
}

export async function seeColleagueAskAction(
  link: Unchecked<string>,
): Promise<{ ask: ColleagueAsk; status: "ready" } | { status: "ended" | "notFound" }> {
  return typeof link === "string" && link.length <= MAX_TEXT
    ? seeColleagueAsk(link)
    : { status: "notFound" };
}
