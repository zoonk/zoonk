"use server";

import { getCompanyPath } from "@/lib/company-paths";
import { ownSituationInput, startOwnSituation } from "@zoonk/core/practice/own-situation";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const FAILED = { isFailed: true, stop: null } as const;
const ownSchema = ownSituationInput.extend({ company: z.string() });

export async function startOwnAction(sent: Unchecked<z.infer<typeof ownSchema>>) {
  const parsed = ownSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, description, offer, reaction, runId } = parsed.data;
  const made = await startOwnSituation({ company, description, offer, reaction, runId });

  if (made.status !== "ready") {
    return FAILED;
  }

  return { href: getCompanyPath(company, `/practice/run/${runId}`), stop: made.data.stop };
}
