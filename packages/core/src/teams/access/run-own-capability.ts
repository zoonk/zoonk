import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { type z } from "zod";
import { type CompanyCaller, getCompanyCaller } from "../../companies/company-caller";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { followTimeZone } from "../people/_utils/follow-time-zone";
import { shareOwnStay } from "../people/_utils/lock-company";
import { type OwnCapability, type OwnChange, type OwnRead } from "./define-teams-capability";
import { findCompanyId } from "./find-company";
import { type OwnDb, ownDb } from "./own-db";
import { refreshCompany, tagCompany } from "./run-teams-capability";
import { type TeamsActor, findTeamsActor } from "./teams-actor";
import { NOT_FOUND, type Outcome, type TeamsAnswer, toOutcome, typed } from "./teams-answer";

async function findBegunIds(
  client: TransactionClient,
  { organizationId, userId }: Pick<CompanyCaller, "organizationId" | "userId">,
): Promise<string[]> {
  const parts = await client
    .selectDistinct({ trainingId: tables.teamsOwnParts.trainingId })
    .from(tables.teamsOwnParts)
    .where(matching.teamsOwnParts({ organizationId, userId, workId: { isNull: true } }));

  return parts.map(({ trainingId }) => trainingId);
}

async function findEverPersonIds(
  client: TransactionClient,
  { organizationId, userId }: Pick<CompanyCaller, "organizationId" | "userId">,
): Promise<string[]> {
  const rows = await client.query.teamsPeople.findMany({
    columns: { id: true },
    where: { organizationId, userId },
  });

  return rows.map(({ id }) => id);
}

/** Whoever asks is read again, and what isn't in the output is dropped. */
async function runWith({
  caller,
  capability,
  db: client,
  now,
  run,
}: {
  caller: CompanyCaller;
  capability: OwnCapability;
  db: TransactionClient;
  now: Date;
  run: (given: {
    actor: TeamsActor;
    db: OwnDb;
    now: Date;
    tx: TransactionClient;
  }) => Promise<unknown>;
}): Promise<Outcome> {
  const actor = await findTeamsActor(client, caller);

  if (!actor) {
    return NOT_FOUND;
  }

  if (capability.kind === "change") {
    await followTimeZone(actor);
  }

  const [begunIds, everPersonIds] = await Promise.all([
    findBegunIds(client, actor),
    findEverPersonIds(client, actor),
  ]);

  const mine = ownDb(client, { ...actor, begunIds, everPersonIds });
  const found = await run({ actor, db: mine, now, tx: client });
  return { data: capability.output.parse(found), status: "ready" };
}

async function runRead(
  capability: OwnRead,
  { caller, sent }: { caller: CompanyCaller; sent: unknown },
): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  return prepared.status === "invalid"
    ? prepared
    : runWith({ caller, capability, db, now: await getRequestInstant(), run: prepared.run });
}

async function runChange(
  capability: OwnChange,
  { caller, sent }: { caller: CompanyCaller; sent: unknown },
): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const run = await prepared.run();

  return db.transaction(async (tx) => {
    await shareOwnStay(tx, caller);
    return runWith({ caller, capability, db: tx, now: new Date(), run });
  });
}

/** Only somebody signed in passes, never an AI. */
export async function runOwnCapability({
  capability,
  company,
  sent,
}: {
  capability: OwnCapability;
  company: string;
  sent: unknown;
}): Promise<Outcome> {
  const organizationId = await findCompanyId(db, company);

  if (!organizationId) {
    return NOT_FOUND;
  }

  const caller = await getCompanyCaller({ organizationId });

  if ("status" in caller) {
    return caller;
  }

  const ran =
    capability.kind === "read"
      ? runRead(capability, { caller, sent })
      : runChange(capability, { caller, sent });

  // oxlint-disable-next-line zoonk/no-silent-catch -- `toOutcome` throws again what isn't a refusal.
  return ran.catch((error: unknown) => toOutcome(error));
}

/** For what somebody opens or looks for right now. Nothing keeps the answer. */
export async function readOwn<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: OwnRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  return typed(capability, await runOwnCapability({ capability, company, sent: asked.input }));
}

/** For a page: call it from a function of your own with `"use cache: private"`. It tags itself. */
export async function askOwn<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: OwnRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  await tagCompany(company);

  return readOwn(capability, { company, input: asked.input });
}

/**
 * Has their pages read again. A lesson being played keeps what's on the screen, so its saves use
 * `runOwnCapability`.
 */
export async function changeOwn<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: OwnChange<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  const outcome = await runOwnCapability({ capability, company, sent: asked.input });
  await refreshCompany(company, outcome);

  return typed(capability, outcome);
}
