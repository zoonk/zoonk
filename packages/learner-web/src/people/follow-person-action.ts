"use server";

import { followPerson, unfollowPerson } from "@zoonk/core/people/following/follow-person";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { logRefusedInput } from "../lib/refused-input";

const inputSchema = z.object({ follows: z.boolean(), username: z.string().min(1) });

/** An action, so the pages the router kept show it too. */
export async function followPersonAction(
  input: Unchecked<{ follows: boolean; username: string }>,
): Promise<boolean> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("followPersonAction", parsed.error);
    return false;
  }

  const { follows, username } = parsed.data;
  const { status } = follows ? await followPerson(username) : await unfollowPerson(username);
  return status === "ready";
}
