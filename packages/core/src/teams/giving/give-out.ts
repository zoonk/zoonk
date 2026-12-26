import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { findReachedPeople } from "../work/find-reached-people";
import { GIVE_LOT } from "../work/give-lot";
import { giveMissing } from "../work/give-missing";

type OneLot = {
  assignmentId: string;
  isRedated?: boolean;
  /** Its law's dates changed here. */
  isRescheduled?: boolean;
  now: Date;
  organizationId: string;
  personIds: string[];
};

export async function giveLot(
  tx: TransactionClient,
  {
    assignmentId,
    isRedated = false,
    isRescheduled = false,
    now,
    organizationId,
    personIds,
  }: OneLot,
): Promise<void> {
  const works = await giveMissing(tx, {
    now,
    organizationId,
    personIds,
    redatedId: isRedated ? assignmentId : undefined,
    rescheduledId: isRescheduled ? assignmentId : undefined,
  });

  const got = works.filter((work) => work.assignmentId === assignmentId);

  await oweMessages(tx, {
    about: assignmentId,
    kind: "given",
    personIds: got.map(({ personId }) => personId),
  });
}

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
 * To as many as one write holds. A bigger company's people get theirs from a workflow owed here, and the page
 * says it's going.
 */
export async function giveOut(
  tx: TransactionClient,
  {
    assignmentId,
    isRedated,
    isRescheduled,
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
          input: { assignmentId, isRedated, isRescheduled, job: "giveToAll", organizationId },
          kind: "teams" as const,
        },
      ],
      userId,
    });

    return { isGoing: true, people };
  }

  await giveLot(tx, {
    assignmentId,
    isRedated,
    isRescheduled,
    now,
    organizationId,
    personIds: lots.flat(),
  });

  return { isGoing: false, people };
}

type InCompany = { organizationId: string };

/** A lead's own door would count only their team. */
export function countWhoWorksThere(tx: TransactionClient, { organizationId }: InCompany) {
  return systemDb(tx, organizationId).countThere();
}

export function countTargets(
  tx: TransactionClient,
  { assignmentId, organizationId }: InCompany & { assignmentId: string },
) {
  return systemDb(tx, organizationId).$count(
    tables.teamsAssignmentTargets,
    matching.teamsAssignmentTargets({
      OR: [{ personId: { isNull: true } }, { person: { leftOn: { isNull: true } } }],
      assignmentId,
    }),
  );
}
