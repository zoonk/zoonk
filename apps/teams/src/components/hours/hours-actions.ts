"use server";

import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { changeWorkingHours } from "@zoonk/core/teams/messages/change-working-hours";
import { type WorkingHours } from "@zoonk/core/teams/messages/working-hours";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const INVALID = { message: "Not what this takes", status: "invalid" } as const;
const hoursSchema = z.object({ company: z.string(), input: changeWorkingHours.input });

export async function changeHoursAction(
  sent: Unchecked<z.input<typeof hoursSchema>>,
): Promise<TeamsAnswer<{ hours: WorkingHours | null }>> {
  const { data } = hoursSchema.safeParse(sent);
  return data ? changeTeams(changeWorkingHours, data) : INVALID;
}
