"use server";

import { getCompanyPath } from "@/lib/company-paths";
import { joinColleague } from "@zoonk/core/practice/join-colleague";
import { changeOwn } from "@zoonk/core/teams/access/run-own-capability";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";

const FAILED = { isFailed: true } as const;
const joinSchema = z.object({ code: z.string(), company: z.string() });

/** Opens the other side of a colleague's practice, on this phone. */
export async function joinColleagueAction(sent: Unchecked<z.infer<typeof joinSchema>>) {
  const parsed = joinSchema.safeParse(sent);

  if (!parsed.success) {
    return FAILED;
  }

  const { code, company } = parsed.data;
  const joined = await changeOwn(joinColleague, { company, input: { code } });

  return joined.status === "ready"
    ? { href: getCompanyPath(company, `/practice/run/${joined.data.runId}`) }
    : FAILED;
}
