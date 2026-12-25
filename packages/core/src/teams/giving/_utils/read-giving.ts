import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor, holdsNeed } from "../../access/teams-actor";
import { notThere, refuse } from "../../access/teams-answer";
import { isInAMonth } from "../../path/_utils/in-a-month";
import { byName } from "../../people/_utils/by-name";
import { countTargets } from "../give-out";

const NAMED = 3;

export type Named = { id: string; name: string };

export function nameSome(rows: readonly Named[]): string[] {
  return rows.length > NAMED ? [] : rows.map(({ name }) => name);
}

/** Whoever this person doesn't reach isn't in it. */
export async function findNamed(
  db: PeopleDb,
  { groupIds, personIds }: { groupIds: readonly string[]; personIds: readonly string[] },
): Promise<Named[]> {
  const select = { columns: { id: true, name: true } } as const;

  const [groups, people] = await Promise.all([
    db.query.teamsGroups.findMany({ ...select, where: { id: { in: [...groupIds] } } }),
    db.query.teamsPeople.findMany({
      ...select,
      where: { id: { in: [...personIds] }, leftOn: { isNull: true } },
    }),
  ]);

  return [...groups.toSorted(byName), ...people.toSorted(byName)];
}

/**
 * What a first month gives is changed in that month, and what everybody has is for whoever runs the company to
 * change, for one person too.
 */
function checkGiving(
  actor: Pick<TeamsActor, "leads" | "role">,
  { forEveryone, isInMonth }: { forEveryone: boolean; isInMonth: boolean },
): void {
  if (isInMonth) {
    refuse("partOfMonth");
  }

  if (forEveryone && !holdsNeed(actor, "runs")) {
    refuse("everyoneIsTheirs");
  }
}

export async function readTheirs(
  { actor, db }: { actor: TeamsActor; db: PeopleDb },
  workId: string,
) {
  const work = await db.query.teamsWorks.findFirst({
    with: {
      assignment: { columns: { forEveryone: true, pathId: true, words: true } },
      situation: { columns: { title: true } },
      training: { columns: { title: true } },
    },
    where: { doneOn: { isNull: true }, id: workId },
  });

  if (!work) {
    return notThere();
  }

  const { assignment, situation, training, ...row } = work;
  checkGiving(actor, { forEveryone: assignment.forEveryone, isInMonth: isInAMonth(work) });
  return { ...row, title: training?.title ?? situation?.title ?? assignment.words };
}

/**
 * For whoever may change it for everybody who has it: whoever runs the company, or a lead when it's for their
 * own people alone.
 */
export async function readGiving(
  { actor, db, tx }: { actor: TeamsActor; db: PeopleDb; tx: TransactionClient },
  assignmentId: string,
) {
  const [assignment, targets, allTargets] = await Promise.all([
    db.query.teamsAssignments.findFirst({
      with: { situation: { columns: { title: true } }, training: { columns: { title: true } } },
      where: { id: assignmentId },
    }),
    db.query.teamsAssignmentTargets.findMany({ where: { assignmentId } }),
    countTargets(tx, { assignmentId, organizationId: actor.organizationId }),
  ]);

  if (!assignment) {
    return notThere();
  }

  const { forEveryone, pathId } = assignment;
  checkGiving(actor, { forEveryone, isInMonth: pathId !== null });

  const to = await findNamed(db, {
    groupIds: targets.flatMap(({ groupId }) => groupId ?? []),
    personIds: targets.flatMap(({ personId }) => personId ?? []),
  });

  if (to.length === 0 && allTargets > 0) {
    return notThere();
  }

  // It's also for somebody this person doesn't lead, whose name never reaches them.
  if (to.length < allTargets) {
    return refuse("alsoSomebodyElses");
  }

  const { situation, training, ...row } = assignment;
  return { ...row, title: training?.title ?? situation?.title ?? row.words, to };
}
