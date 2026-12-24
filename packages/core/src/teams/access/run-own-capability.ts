import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { type z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type CompanyCaller, getCompanyCaller } from "../../companies/company-caller";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { shareOwnStay } from "../people/_utils/lock-company";
import { type OwnCapability, type OwnChange, type OwnRead } from "./define-teams-capability";
import { findCompanyId } from "./find-company";
import { type OwnDb, ownDb } from "./own-db";
import { getTeamsTag } from "./run-teams-capability";
import { type TeamsActor, findTeamsActor } from "./teams-actor";
import { NOT_FOUND, type Outcome, type TeamsAnswer, toOutcome } from "./teams-answer";

function typed<Output extends z.ZodType>(
  _capability: { output: Output },
  outcome: Outcome,
): TeamsAnswer<z.output<Output>> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own `output` parsed it.
  return outcome as TeamsAnswer<z.output<Output>>;
}

/** The open courses they began by themselves, which stay theirs to finish once nobody else can begin them. */
async function findBegunIds(
  db: TransactionClient,
  { organizationId, userId }: Pick<CompanyCaller, "organizationId" | "userId">,
): Promise<string[]> {
  const parts = await db.teamsOwnPart.findMany({
    distinct: ["trainingId"],
    select: { trainingId: true },
    where: { organizationId, userId, workId: null },
  });

  return parts.map(({ trainingId }) => trainingId);
}

/** Whoever asks is read again, and what isn't in the output is dropped. */
async function runWith({
  caller,
  capability,
  db,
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
  const actor = await findTeamsActor(db, caller);

  if (!actor) {
    return NOT_FOUND;
  }

  const begunIds = await findBegunIds(db, actor);
  const found = await run({ actor, db: ownDb(db, { ...actor, begunIds }), now, tx: db });
  return { data: capability.output.parse(found), status: "ready" };
}

async function runRead(
  capability: OwnRead,
  { caller, sent }: { caller: CompanyCaller; sent: unknown },
): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  return prepared.status === "invalid"
    ? prepared
    : runWith({
        caller,
        capability,
        db: prisma,
        now: await getRequestInstant(),
        run: prepared.run,
      });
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

  return prisma.$transaction(async (tx) => {
    await shareOwnStay(tx, caller);
    return runWith({ caller, capability, db: tx, now: new Date(), run });
  });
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
      ? runRead(capability, { caller, sent })
      : runChange(capability, { caller, sent });

  // oxlint-disable-next-line zoonk/no-silent-catch -- `toOutcome` throws again what isn't a refusal.
  return ran.catch((error: unknown) => toOutcome(error));
}

/** Reads outside a page, for what somebody opens or looks for right now. Nothing keeps the answer. */
export async function readOwn<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: OwnRead<Input, Output>,
  { company, ...asked }: { company: string; input: z.input<Input> },
): Promise<TeamsAnswer<z.output<Output>>> {
  return typed(capability, await runOwnCapability({ capability, company, sent: asked.input }));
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

  return readOwn(capability, { company, input: asked.input });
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
