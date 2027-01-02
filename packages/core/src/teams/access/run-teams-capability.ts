import "server-only";
import { BRAND_PROPOSE_SCOPE, BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { type TransactionClient, db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { type z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type CompanyCaller } from "../../companies/company-caller";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { followTimeZone } from "../people/_utils/follow-time-zone";
import { shareCompany } from "../people/_utils/lock-company";
import { settle } from "../people/keep-owned";
import { type Asker, FRESH_ASKER, PAGE_ASKER } from "./asker";
import { companyDb } from "./company-db";
import {
  type Prepared,
  type TeamsCapability,
  type TeamsChange,
  type TeamsRead,
} from "./define-teams-capability";
import { findCompanyId } from "./find-company";
import { writeTeamsHistory } from "./history";
import {
  type FoundActor,
  type TeamsActor,
  findReach,
  findTeamsActor,
  holdsNeed,
} from "./teams-actor";
import { NOT_FOUND, type Outcome, type TeamsAnswer, toOutcome, typed } from "./teams-answer";

export function getTeamsTag(organizationId: string): string {
  return `teams:${organizationId}`;
}

export async function tagCompany(company: string): Promise<void> {
  const organizationId = await PAGE_ASKER.findCompanyId(company);

  if (organizationId) {
    cacheTag(getTeamsTag(organizationId));
  }
}

export async function refreshCompany(company: string, { status }: Outcome): Promise<void> {
  const organizationId = status === "ready" ? await findCompanyId(db, company) : null;

  if (organizationId) {
    revalidateCacheTags([getTeamsTag(organizationId)]);
  }
}

async function getCaller(capability: TeamsCapability, company: string, asker: Asker) {
  const organizationId = await asker.findCompanyId(company);

  if (!organizationId) {
    return NOT_FOUND;
  }

  const scope = capability.kind === "read" ? BRAND_READ_SCOPE : BRAND_PROPOSE_SCOPE;
  return asker.findCaller({ organizationId, toolScope: capability.tool ? scope : undefined });
}

type Allowed = { actor: FoundActor; refused: null } | { refused: Outcome };

function checkNeed(actor: FoundActor | null, capability: Pick<TeamsCapability, "needs">): Allowed {
  if (!actor) {
    return { refused: NOT_FOUND };
  }

  return holdsNeed(actor, capability.needs)
    ? { actor, refused: null }
    : { refused: { status: "forbidden" } };
}

/** Who asks and what they sent, both checked before any door opens. */
function admit<Run>(
  asker: FoundActor | null,
  capability: Pick<TeamsCapability, "needs"> & { prepare: (sent: unknown) => Prepared<Run> },
  sent: unknown,
): { actor: FoundActor; refused: null; run: Run } | { refused: Outcome } {
  const allowed = checkNeed(asker, capability);

  if (allowed.refused) {
    return allowed;
  }

  const prepared = capability.prepare(sent);

  return prepared.status === "invalid"
    ? { refused: prepared }
    : { actor: allowed.actor, refused: null, run: prepared.run };
}

async function openDoor(
  tx: TransactionClient,
  { actor, reach }: { actor: TeamsActor; reach: TeamsCapability["reach"] },
) {
  return companyDb(tx, {
    organizationId: actor.organizationId,
    personId: actor.personId,
    reach: reach === "people" ? await findReach(tx, actor) : { kind: "nobody" },
  });
}

async function runRead({
  asker,
  caller,
  capability,
  sent,
}: {
  asker: Asker;
  caller: CompanyCaller;
  capability: TeamsRead;
  sent: unknown;
}): Promise<Outcome> {
  const admitted = admit(await asker.findActor(caller), capability, sent);

  if (admitted.refused) {
    return admitted.refused;
  }

  const { actor } = admitted;
  const client = await openDoor(db, { actor, reach: capability.reach });
  const found = await admitted.run({ actor, db: client, now: await getRequestInstant() });
  return { data: capability.output.parse(found), status: "ready" };
}

export async function saveTeamsChange(
  tx: TransactionClient,
  { caller, capability, sent }: { caller: CompanyCaller; capability: TeamsChange; sent: unknown },
): Promise<Outcome> {
  const hold = capability.changesPeople ? settle : shareCompany;
  await hold(tx, caller.organizationId);
  const admitted = admit(await findTeamsActor(tx, caller), capability, sent);

  if (admitted.refused) {
    return admitted.refused;
  }

  const { actor } = admitted;
  await followTimeZone(actor);
  const client = await openDoor(tx, { actor, reach: capability.reach });
  const changed = await admitted.run({ actor, db: client, now: new Date(), tx });
  const data = capability.output.parse(changed.output);

  if (!changed.isRepeat) {
    await writeTeamsHistory(tx, { actor, entry: { ...changed, what: capability.name } });
  }

  return { data, status: "ready" };
}

function run({
  asker,
  caller,
  capability,
  sent,
}: {
  asker: Asker;
  caller: CompanyCaller;
  capability: TeamsCapability;
  sent: unknown;
}): Promise<Outcome> {
  return capability.kind === "read"
    ? runRead({ asker, caller, capability, sent })
    : db.transaction((tx) => saveTeamsChange(tx, { caller, capability, sent }));
}

export async function runTeamsCapability({
  asker = FRESH_ASKER,
  capability,
  company,
  sent,
}: {
  asker?: Asker;
  capability: TeamsCapability;
  company: string;
  sent: unknown;
}): Promise<Outcome> {
  const caller = await getCaller(capability, company, asker);

  if ("status" in caller) {
    return caller;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- `toOutcome` throws again what isn't a refusal.
  return run({ asker, caller, capability, sent }).catch((error: unknown) => toOutcome(error));
}

/** For what somebody is choosing right now. Nothing keeps the answer. */
export async function readTeams<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  return typed(capability, await runTeamsCapability({ capability, company, sent: asked.input }));
}

/**
 * For a page: export a function of your own with `"use cache: private"` that takes plain values and calls
 * this, so the page can be ready before the tap. It tags itself.
 */
export async function askTeams<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  await tagCompany(company);

  return typed(
    capability,
    await runTeamsCapability({ asker: PAGE_ASKER, capability, company, sent: asked.input }),
  );
}

export async function changeTeams<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsChange<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  const outcome = await runTeamsCapability({ capability, company, sent: asked.input });
  await refreshCompany(company, outcome);

  return typed(capability, outcome);
}
