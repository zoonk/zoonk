"use server";

import { type Sent, changeSent } from "@/lib/actions/change-for";
import { changeWorkingHours } from "@zoonk/core/teams/messages/change-working-hours";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function changeHoursAction(sent: Unchecked<Sent<typeof changeWorkingHours>>) {
  return changeSent(changeWorkingHours, sent);
}
