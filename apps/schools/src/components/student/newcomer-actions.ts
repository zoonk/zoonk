"use server";

import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { seatNewcomer } from "@zoonk/core/schools/day/newcomer";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const inputSchema = z.object({ besideId: z.string(), enrollmentId: z.string() });

/** False when it couldn't be saved. */
export async function seatNewcomerAction(
  input: Unchecked<z.input<typeof inputSchema>>,
): Promise<boolean> {
  const sent = inputSchema.safeParse(input);

  if (!sent.success) {
    return false;
  }

  const { besideId, enrollmentId } = sent.data;
  const { status } = await changeSchool(seatNewcomer, { besideId, enrollmentId });
  return status === "ready";
}
