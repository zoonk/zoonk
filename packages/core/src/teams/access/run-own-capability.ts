import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { type z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type CompanyCaller, getCompanyCaller } from "../../companies/company-caller";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type OwnCapability, type OwnChange, type OwnRead } from "./define-teams-capability";
import { findCompanyId } from "./find-company";
import { ownDb } from "./own-db";
import { getTeamsTag } from "./run-teams-capability";
import { findTeamsActor } from "./teams-actor";
import { NOT_FOUND, type Outcome, type TeamsAnswer, toOutcome } from "./teams-answer";

function typed<Output extends z.ZodType>(
  _capability: { output: Output },
  outcome: Outcome,
): TeamsAnswer<z.output<Output>> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own `output` parsed it.
  return outcome as TeamsAnswer<z.output<Output>>;
}

async function runWith({
  caller,
  capability,
  db,
  now,
  sent,
}: {
  caller: CompanyCaller;
  capability: OwnCapability;
  db: TransactionClient;
  now: Date;
  sent: unknown;
}): Promise<Outcome> {
  const actor = await findTeamsActor(db, caller);

  if (!actor) {
    return NOT_FOUND;
  }

  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const found = await prepared.run({ actor, db: ownDb(db, actor), now, tx: db });
  return { data: capability.output.parse(found), status: "ready" };
}

/** One of a person's own capabilities, for themselves. Only somebody signed in passes, never an AI. */
export async function runOwnCapability({
  capability,
  company,
  sent,
}: {
  capability: OwnCapability;
  /** Its address or its id. */
  company: string;
  sent: unknown;
}): Promise<Outcome> {
  const organizationId = await findCompanyId(prisma, company);

  if (!organizationId) {
    return NOT_FOUND;
  }

  const caller = await getCompanyCaller({ organizationId });

  if ("status" in caller) {
    return caller;
  }

  const ran =
    capability.kind === "read"
      ? runWith({ caller, capability, db: prisma, now: await getRequestInstant(), sent })
      : prisma.$transaction((tx) => runWith({ caller, capability, db: tx, now: new Date(), sent }));

  // oxlint-disable-next-line zoonk/no-silent-catch -- `toOutcome` throws again what isn't a refusal.
  return ran.catch((error: unknown) => toOutcome(error));
}

/** Reads for a page of theirs: call it from a function of your own with `"use cache: private"`. It tags itself. */
export async function askOwn<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: OwnRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  const organizationId = await findCompanyId(prisma, company);

  if (organizationId) {
    cacheTag(getTeamsTag(organizationId));
  }

  return typed(capability, await runOwnCapability({ capability, company, sent: asked.input }));
}

/**
 * Makes a change from an action, and has their pages read again. A lesson being played keeps what's on the
 * screen, so its saves use `runOwnCapability`.
 */
export async function changeOwn<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: OwnChange<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  const outcome = await runOwnCapability({ capability, company, sent: asked.input });
  const organizationId = outcome.status === "ready" ? await findCompanyId(prisma, company) : null;

  if (organizationId) {
    revalidateCacheTags([getTeamsTag(organizationId)]);
  }

  return typed(capability, outcome);
}
