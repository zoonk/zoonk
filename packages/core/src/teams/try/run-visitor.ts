import "server-only";
import { prisma } from "@zoonk/db";
import { type z } from "zod";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type OwnCapability } from "../access/define-teams-capability";
import { ownDb } from "../access/own-db";
import { type TeamsActor } from "../access/teams-actor";
import { NOT_FOUND, type Outcome, type TeamsAnswer, toOutcome } from "../access/teams-answer";
import { VISITOR_CLIENT, readVisitor } from "./visitor";

type Visitor = NonNullable<Awaited<ReturnType<typeof readVisitor>>>;

/** They work nowhere, so nothing is on anybody's list by this id, and their own rows go by their guest account. */
function toActor({ organizationId, userId }: Visitor): TeamsActor {
  return {
    clientId: VISITOR_CLIENT,
    leads: [],
    name: "",
    organizationId,
    personId: userId,
    role: "learns",
    seesNames: false,
    userId,
  };
}

async function run(
  capability: OwnCapability,
  { sent, visitor }: { sent: unknown; visitor: Visitor },
): Promise<Outcome> {
  const actor = toActor(visitor);

  const toOutput = (found: unknown) =>
    ({ data: capability.output.parse(found), status: "ready" }) as const;

  if (capability.kind === "read") {
    const prepared = capability.prepare(sent);

    return prepared.status === "invalid"
      ? prepared
      : toOutput(
          await prepared.run({ actor, db: ownDb(prisma, actor), now: await getRequestInstant() }),
        );
  }

  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const change = await prepared.run();

  return prisma.$transaction(async (tx) =>
    toOutput(await change({ actor, db: ownDb(tx, actor), now: new Date(), tx })),
  );
}

/**
 * One of a person's own capabilities for somebody with no account, in Zoonk's own company. Practice alone calls
 * it: nothing else there is anybody's to try.
 */
export async function runVisitorCapability<Output extends z.ZodType>({
  capability,
  sent,
  visitor: given,
}: {
  capability: OwnCapability & { output: Output };
  sent: unknown;
  /** Whoever was just made in this request, whose cookie the browser doesn't have yet. */
  visitor?: Visitor;
}): Promise<TeamsAnswer<z.output<Output>>> {
  const visitor = given ?? (await readVisitor());

  if (!visitor) {
    return NOT_FOUND;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- `toOutcome` throws again what isn't a refusal.
  const outcome = await run(capability, { sent, visitor }).catch((error: unknown) =>
    toOutcome(error),
  );

  return outcome.status === "ready"
    ? { data: capability.output.parse(outcome.data), status: "ready" }
    : outcome;
}
