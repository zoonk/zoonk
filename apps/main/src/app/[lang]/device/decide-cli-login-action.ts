"use server";

import { decideCliLogin } from "@zoonk/core/staff/decide-cli-login";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const decisionSchema = z.object({
  decision: z.enum(["approve", "deny"]),
  shown: z.enum(["companies", "staff"]),
  userCode: z.string(),
});

export async function decideCliLoginAction(input: Unchecked<z.input<typeof decisionSchema>>) {
  const parsed = decisionSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("decideCliLoginAction", parsed.error);
    return { status: "notFound" } as const;
  }

  return decideCliLogin(parsed.data);
}
