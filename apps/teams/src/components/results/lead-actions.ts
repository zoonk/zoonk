"use server";

import { type Sent, changeSent } from "@/lib/actions/change-for";
import { openPerson } from "@zoonk/core/teams/results/see-person";
import { writeToPeople } from "@zoonk/core/teams/results/write-to-people";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function writeToPeopleAction(sent: Unchecked<Sent<typeof writeToPeople>>) {
  return changeSent(writeToPeople, sent);
}

export async function openPersonAction(sent: Unchecked<Sent<typeof openPerson>>) {
  return changeSent(openPerson, sent);
}
