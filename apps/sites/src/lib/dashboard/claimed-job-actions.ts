"use server";

import { showChange } from "@zoonk/core/cache/show-change";
import { answerClaimedJob } from "@zoonk/core/people/proof/company-answers";
import { type ClaimedJobAnswer } from "@zoonk/core/people/proof/contract";
import { profileDateSchema } from "@zoonk/core/people/public/contract";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const inputSchema = z.object({
  answer: z.object({
    didIt: z.boolean(),
    ended: profileDateSchema.nullable(),
    isCurrent: z.boolean(),
    started: profileDateSchema.nullable(),
    title: z.string(),
  }),
  id: uuidSchema(),
});

/** `changed`: the person wrote over it since the team read it, or took it back. */
export async function answerClaimedJobAction(
  input: Unchecked<{ answer: ClaimedJobAnswer; id: string }>,
): Promise<"changed" | "done" | "failed"> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("answerClaimedJobAction", parsed.error);
    return "failed";
  }

  const { status } = await answerClaimedJob(parsed.data);
  showChange();

  if (status === "done") {
    return "done";
  }

  return status === "changed" || status === "notFound" ? "changed" : "failed";
}
