import "server-only";
import { BRAND_PROPOSE_SCOPE, BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { type TransactionClient, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { type z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type CompanyCaller, getCompanyCaller } from "../../companies/company-caller";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { lockCompany, shareCompany } from "../people/_utils/lock-company";
import { companyDb } from "./company-db";
import { type TeamsCapability, type TeamsChange, type TeamsRead } from "./define-teams-capability";
import { findCompanyId } from "./find-company";
import { writeTeamsHistory } from "./history";
import { type TeamsActor, findReach, findTeamsActor, holdsNeed } from "./teams-actor";
import { NOT_FOUND, type Outcome, type TeamsAnswer, toOutcome } from "./teams-answer";

/** Every page of a company's is read again after a change there. */
export function getTeamsTag(organizationId: string): string {
  return `teams:${organizationId}`;
}

function typed<Output extends z.ZodType>(
  _capability: { output: Output },
  outcome: Outcome,
): TeamsAnswer<z.output<Output>> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own `output` parsed it.
  return outcome as TeamsAnswer<z.output<Output>>;
}

async function getCaller(capability: TeamsCapability, company: string) {
  const organizationId = await findCompanyId(prisma, company);

  if (!organizationId) {
    return NOT_FOUND;
  }

  const scope = capability.kind === "read" ? BRAND_READ_SCOPE : BRAND_PROPOSE_SCOPE;
  return getCompanyCaller({ organizationId, toolScope: capability.tool ? scope : undefined });
}

type Allowed = { actor: TeamsActor; refused: null } | { refused: Outcome };

async function findAllowed({
  caller,
  capability,
  db,
}: {
  caller: CompanyCaller;
  capability: TeamsCapability;
  db: TransactionClient;
}): Promise<Allowed> {
  const actor = await findTeamsActor(db, caller);

  if (!actor) {
    return { refused: NOT_FOUND };
  }

  return holdsNeed(actor, capability.needs)
    ? { actor, refused: null }
    : { refused: { status: "forbidden" } };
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
  caller,
  capability,
  sent,
}: {
  caller: CompanyCaller;
  capability: TeamsRead;
  sent: unknown;
}): Promise<Outcome> {
  const allowed = await findAllowed({ caller, capability, db: prisma });

  if (allowed.refused) {
    return allowed.refused;
  }

  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const { actor } = allowed;
  const db = await openDoor(prisma, { actor, reach: capability.reach });
  const found = await prepared.run({ actor, db, now: await getRequestInstant() });
  return { data: capability.output.parse(found), status: "ready" };
}

/** A change inside somebody else's write, as this caller: a proposal's yes applies what their own page would. */
export async function saveTeamsChange(
  tx: TransactionClient,
  { caller, capability, sent }: { caller: CompanyCaller; capability: TeamsChange; sent: unknown },
): Promise<Outcome> {
  const hold = capability.changesPeople ? lockCompany : shareCompany;
  await hold(tx, caller.organizationId);
  const allowed = await findAllowed({ caller, capability, db: tx });

  if (allowed.refused) {
    return allowed.refused;
  }

  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const { actor } = allowed;
  const db = await openDoor(tx, { actor, reach: capability.reach });
  const changed = await prepared.run({ actor, db, now: new Date(), tx });
  const data = capability.output.parse(changed.output);

  if (!changed.isRepeat) {
    await writeTeamsHistory(tx, { actor, entry: { ...changed, what: capability.name } });
  }

  return { data, status: "ready" };
}

function run({
  caller,
  capability,
  sent,
}: {
  caller: CompanyCaller;
  capability: TeamsCapability;
  sent: unknown;
}): Promise<Outcome> {
  return capability.kind === "read"
    ? runRead({ caller, capability, sent })
    : prisma.$transaction((tx) => saveTeamsChange(tx, { caller, capability, sent }));
}

/**
 * One capability picked by name, as the company's AI, the API and the tests do. `company` is its address or its
 * id.
 */
export async function runTeamsCapability({
  capability,
  company,
  sent,
}: {
  capability: TeamsCapability;
  company: string;
  sent: unknown;
}): Promise<Outcome> {
  const caller = await getCaller(capability, company);

  if ("status" in caller) {
    return caller;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- `toOutcome` throws again what isn't a refusal.
  return run({ caller, capability, sent }).catch((error: unknown) => toOutcome(error));
}

/** Reads from an action, for what somebody is choosing right now. Nothing keeps the answer. */
export async function readTeams<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  return typed(capability, await runTeamsCapability({ capability, company, sent: asked.input }));
}

/**
 * Reads for a page. Export a function of your own with `"use cache: private"` that takes plain values and calls
 * this, so the page can be ready before the tap. It tags itself.
 */
export async function askTeams<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  const organizationId = await findCompanyId(prisma, company);

  if (organizationId) {
    cacheTag(getTeamsTag(organizationId));
  }

  return readTeams(capability, { company, input: asked.input });
}

/** Makes a change from an action, and has the company's pages read again. */
export async function changeTeams<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsChange<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  const outcome = await runTeamsCapability({ capability, company, sent: asked.input });
  const organizationId = outcome.status === "ready" ? await findCompanyId(prisma, company) : null;

  if (organizationId) {
    revalidateCacheTags([getTeamsTag(organizationId)]);
  }

  return typed(capability, outcome);
}
