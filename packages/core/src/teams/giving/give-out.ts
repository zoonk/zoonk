import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { GIVE_LOT } from "../work/give-lot";
import { findReachedPeople, giveMissing } from "../work/give-missing";

type OneLot = {
  assignmentId: string;
  /** Its day changed, so whoever still has it gets the new one. */
  isRedated?: boolean;
  now: Date;
  organizationId: string;
  personIds: string[];
};

/** Gives to these people and owes each a message about what came to be theirs. */
export async function giveLot(
  tx: TransactionClient,
  { assignmentId, isRedated = false, now, organizationId, personIds }: OneLot,
): Promise<void> {
  const redatedId = isRedated ? assignmentId : undefined;
  const works = await giveMissing(tx, { now, organizationId, personIds, redatedId });
  const got = works.filter((work) => work.assignmentId === assignmentId);

  await oweMessages(tx, {
    about: assignmentId,
    kind: "given",
    personIds: got.map(({ personId }) => personId),
  });
}

/** Everybody something given reaches, in lots one write can hold. */
export async function listLots(
  tx: TransactionClient,
  { assignmentId, organizationId }: { assignmentId: string; organizationId: string },
): Promise<string[][]> {
  const people = await findReachedPeople(systemDb(tx, organizationId), assignmentId);

  return Array.from({ length: Math.ceil(people.length / GIVE_LOT) }, (_, index) =>
    people.slice(index * GIVE_LOT, (index + 1) * GIVE_LOT),
  );
}

/**
 * Gives now to as many as one write holds. A bigger company's people get theirs from a workflow owed here, and
 * the page says it's going.
 */
export async function giveOut(
  tx: TransactionClient,
  {
    assignmentId,
    isRedated,
    now,
    organizationId,
    userId,
  }: Omit<OneLot, "personIds"> & { userId: string },
): Promise<{ isGoing: boolean; people: number }> {
  const lots = await listLots(tx, { assignmentId, organizationId });
  const people = lots.flat().length;

  if (lots.length > 1) {
    await oweFollowUps({
      db: tx,
      followUps: [
        {
          input: { assignmentId, isRedated, job: "giveToAll", organizationId },
          kind: "teams" as const,
        },
      ],
      userId,
    });

    return { isGoing: true, people };
  }

  await giveLot(tx, { assignmentId, isRedated, now, organizationId, personIds: lots.flat() });
  return { isGoing: false, people };
}

type InCompany = { organizationId: string };

/** Everybody who works there. A lead's own door would count only their team. */
export function countWhoWorksThere(tx: TransactionClient, { organizationId }: InCompany) {
  return systemDb(tx, organizationId).teamsStay.count({ where: { toDay: null } });
}

/** Every team something is for and everybody still there, whoever this person reaches. */
export function countTargets(
  tx: TransactionClient,
  { assignmentId, organizationId }: InCompany & { assignmentId: string },
) {
  return systemDb(tx, organizationId).teamsAssignmentTarget.count({
    where: { OR: [{ personId: null }, { person: { leftOn: null } }], assignmentId },
  });
}
