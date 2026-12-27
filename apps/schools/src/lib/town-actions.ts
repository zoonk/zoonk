"use server";

import { acceptTownAgreement } from "@zoonk/core/schools/schools/school-agreement";
import { addTownSchools } from "@zoonk/core/schools/town/add-schools";
import { answerTown } from "@zoonk/core/schools/town/answer-town";
import {
  addSchoolsToTown,
  answerSchool,
  answerTownAsk,
  leaveOwnTown,
  letGoOfSchool,
} from "@zoonk/core/schools/town/change-town";
import { inviteTownLeaders, townLeadersSchema } from "@zoonk/core/schools/town/invite-leaders";
import { endTownSchool, leaveTown } from "@zoonk/core/schools/town/leave-town";
import { letSchoolIn } from "@zoonk/core/schools/town/let-school-in";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";
import { runChange } from "./run-change";

const INVALID = { status: "invalid" } as const;

export async function addTownSchoolsAction(sent: Unchecked<z.input<typeof addTownSchools.input>>) {
  const parsed = addTownSchools.input.safeParse(sent);
  return parsed.success ? addSchoolsToTown(parsed.data) : INVALID;
}

export async function inviteTownLeadersAction(sent: Unchecked<z.input<typeof townLeadersSchema>>) {
  const parsed = townLeadersSchema.safeParse(sent);
  return parsed.success ? inviteTownLeaders(parsed.data) : INVALID;
}

export async function letGoOfSchoolAction(sent: Unchecked<z.input<typeof endTownSchool.input>>) {
  const parsed = endTownSchool.input.safeParse(sent);
  return parsed.success ? letGoOfSchool(parsed.data) : INVALID;
}

export async function answerTownAction(sent: Unchecked<z.input<typeof answerTown.input>>) {
  const parsed = answerTown.input.safeParse(sent);
  return parsed.success ? answerTownAsk(parsed.data) : INVALID;
}

export async function answerSchoolAction(sent: Unchecked<z.input<typeof letSchoolIn.input>>) {
  const parsed = letSchoolIn.input.safeParse(sent);
  return parsed.success ? answerSchool(parsed.data) : INVALID;
}

export async function leaveTownAction(sent: Unchecked<z.input<typeof leaveTown.input>>) {
  const parsed = leaveTown.input.safeParse(sent);
  return parsed.success ? leaveOwnTown(parsed.data) : INVALID;
}

export async function acceptTownAgreementAction(
  sent: Unchecked<z.input<typeof acceptTownAgreement.input>>,
) {
  return runChange(acceptTownAgreement, sent);
}
