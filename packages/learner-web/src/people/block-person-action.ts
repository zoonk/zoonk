"use server";

import { blockPerson } from "@zoonk/core/people/safety/block";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { logRefusedInput } from "../lib/refused-input";

/** An action, so nothing the router kept still shows them. */
export async function blockPersonAction(username: Unchecked<string>): Promise<boolean> {
  if (typeof username !== "string") {
    await logRefusedInput("blockPersonAction");
    return false;
  }

  const { status } = await blockPerson(username);
  return status === "ready";
}
