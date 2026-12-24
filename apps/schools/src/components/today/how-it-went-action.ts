"use server";

import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { sayHowItWent } from "@zoonk/core/schools/day/say-how-it-went";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const inputSchema = z.object({
  classSubjectId: z.string(),
  day: z.string(),
  isFinished: z.boolean(),
  note: z.string(),
  slot: z.number(),
  state: z.enum(["skipped", "taught"]),
});

/** False when it couldn't be saved. */
export async function sayHowItWentAction(
  input: Unchecked<z.input<typeof inputSchema>>,
): Promise<boolean> {
  const sent = inputSchema.safeParse(input);

  if (!sent.success) {
    return false;
  }

  const { status } = await changeSchool(sayHowItWent, sent.data);
  return status === "ready";
}
