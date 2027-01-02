import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { type z } from "zod";
import { type CompanyCaller } from "../../companies/company-caller";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { followTimeZone } from "../people/_utils/follow-time-zone";
import { shareOwnStay } from "../people/_utils/lock-company";
import { type Asker, FRESH_ASKER, PAGE_ASKER, findOwnPast } from "./asker";
import { type OwnCapability, type OwnChange, type OwnRead } from "./define-teams-capability";
import { type OwnDb, ownDb } from "./own-db";
import { refreshCompany, tagCompany } from "./run-teams-capability";
import { type FoundActor, type TeamsActor, findTeamsActor } from "./teams-actor";
import { NOT_FOUND, type Outcome, type TeamsAnswer, toOutcome, typed } from "./teams-answer";

/** What isn't in the output is dropped. */
async function runWith({
  actor,
  capability,
  db: client,
  now,
  past,
  run,
}: {
  actor: FoundActor;
  capability: OwnCapability;
  db: TransactionClient;
  now: Date;
  past: Awaited<ReturnType<typeof findOwnPast>>;
  run: (given: {
    actor: TeamsActor;
    db: OwnDb;
    now: Date;
    tx: TransactionClient;
  }) => Promise<unknown>;
}): Promise<Outcome> {
  const mine = ownDb(client, { ...actor, ...past });
  const found = await run({ actor, db: mine, now, tx: client });
  return { data: capability.output.parse(found), status: "ready" };
}

async function runRead(
  capability: OwnRead,
  { asker, caller, sent }: { asker: Asker; caller: CompanyCaller; sent: unknown },
): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const actor = await asker.findActor(caller);

  if (!actor) {
    return NOT_FOUND;
  }

  const [now, past] = await Promise.all([getRequestInstant(), asker.findOwnPast(actor)]);
  return runWith({ actor, capability, db, now, past, run: prepared.run });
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
    const actor = await findTeamsActor(tx, caller);

    if (!actor) {
      return NOT_FOUND;
    }

    await followTimeZone(actor);
    const past = await findOwnPast(tx, actor);
    return runWith({ actor, capability, db: tx, now: new Date(), past, run });
  });
}

/** Only somebody signed in passes, never an AI. */
export async function runOwnCapability({
  asker = FRESH_ASKER,
  capability,
  company,
  sent,
}: {
  asker?: Asker;
  capability: OwnCapability;
  company: string;
  sent: unknown;
}): Promise<Outcome> {
  const organizationId = await asker.findCompanyId(company);

  if (!organizationId) {
    return NOT_FOUND;
  }

  const caller = await asker.findCaller({ organizationId });

  if ("status" in caller) {
    return caller;
  }

  const ran =
    capability.kind === "read"
      ? runRead(capability, { asker, caller, sent })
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

/**
 * For a page: call it from a function of your own with `"use cache: private"`. It tags itself.
 * copied-on-purpose: what's theirs has a runner of its own, so no company's read can go through it by mistake.
 */
export async function askOwn<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: OwnRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  await tagCompany(company);

  return typed(
    capability,
    await runOwnCapability({ asker: PAGE_ASKER, capability, company, sent: asked.input }),
  );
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
