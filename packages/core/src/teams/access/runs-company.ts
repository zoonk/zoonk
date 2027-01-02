import "server-only";
import { db } from "@zoonk/db";
import { findCompanyId } from "./find-company";
import { getTeamsActor, holdsNeed } from "./teams-actor";

/** Asked before a file somebody sends is opened: reading one is work nobody else gets to ask us for. */
export async function runsCompany(company: string): Promise<boolean> {
  const organizationId = await findCompanyId(db, company);
  const actor = organizationId ? await getTeamsActor({ organizationId }) : null;
  return actor?.status === "ready" && holdsNeed(actor, "runs");
}
