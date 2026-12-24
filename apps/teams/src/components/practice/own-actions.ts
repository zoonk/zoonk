"use server";

import { getCompanyPath } from "@/lib/company-paths";
import { companySituationInput, makeSituation } from "@zoonk/core/practice/company-situation";
import { ownSituationInput, startOwnSituation } from "@zoonk/core/practice/own-situation";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const FAILED = { isFailed: true, stop: null } as const;
const companySchema = companySituationInput.extend({ company: z.string() });
const ownSchema = ownSituationInput.extend({ company: z.string() });

export async function startOwnAction(sent: Unchecked<z.infer<typeof ownSchema>>) {
  const parsed = ownSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, description, offer, reaction, runId } = parsed.data;
  const made = await startOwnSituation({ company, description, offer, reaction, runId });

  if (made.status !== "ready") {
    return { ...FAILED, reason: made.status === "refused" ? made.reason : undefined };
  }

  return { href: getCompanyPath(company, `/practice/run/${runId}`), stop: made.data.stop };
}

export async function makeSituationAction(sent: Unchecked<z.infer<typeof companySchema>>) {
  const parsed = companySchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { company, description, requestId } = parsed.data;
  const made = await makeSituation({ company, description, requestId });

  if (made.status !== "ready") {
    return { ...FAILED, reason: made.status === "refused" ? made.reason : undefined };
  }

  const { situationId, stop } = made.data;
  return { href: getCompanyPath(company, `/practice/situation/${situationId}`), stop };
}
