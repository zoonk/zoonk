import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor } from "../../access/teams-actor";
import { notThere, refuse } from "../../access/teams-answer";
import { countTargets } from "../give-out";

/** More names than these are a number, on a page and in the history. */
const NAMED = 3;

export type Named = { id: string; name: string };

/** Who something is for in a few words: teams first, then people. Empty when there are too many to name. */
export function nameSome(rows: readonly Named[]): string[] {
  return rows.length > NAMED ? [] : rows.map(({ name }) => name);
}

/** The teams and the people of these ids, by name. Whoever this person doesn't reach isn't in it. */
export async function findNamed(
  db: PeopleDb,
  { groupIds, personIds }: { groupIds: readonly string[]; personIds: readonly string[] },
): Promise<Named[]> {
  const byName = {
    orderBy: [{ name: "asc" as const }, { id: "asc" as const }],
    select: { id: true, name: true },
  };

  const [groups, people] = await Promise.all([
    db.teamsGroup.findMany({ ...byName, where: { id: { in: [...groupIds] } } }),
    db.teamsPerson.findMany({ ...byName, where: { id: { in: [...personIds] }, leftOn: null } }),
  ]);

  return [...groups, ...people];
}

/**
 * What a first month gives is changed in that month, and what everybody has is for whoever runs the company to
 * change, for one person too.
 */
export function checkGiving(
  { role }: Pick<TeamsActor, "role">,
  { forEveryone, pathId }: { forEveryone: boolean; pathId: string | null },
): void {
  if (pathId) {
    refuse("partOfMonth");
  }

  if (forEveryone && role !== "runs" && role !== "owns") {
    refuse("everyoneIsTheirs");
  }
}

/** Something one person has open, with what gave it to them, for whoever may change it. */
export async function readTheirs(
  { actor, db }: { actor: TeamsActor; db: PeopleDb },
  workId: string,
) {
  const work = await db.teamsWork.findFirst({
    include: {
      assignment: { select: { forEveryone: true, pathId: true, words: true } },
      situation: { select: { title: true } },
      training: { select: { title: true } },
    },
    where: { doneOn: null, id: workId },
  });

  if (!work) {
    return notThere();
  }

  const { assignment, situation, training, ...row } = work;
  checkGiving(actor, assignment);
  return { ...row, title: training?.title ?? situation?.title ?? assignment.words };
}

/**
 * Something given, for whoever may change it for everybody who has it: whoever runs the company, or a lead when
 * it's for their own people alone.
 */
export async function readGiving(
  { actor, db, tx }: { actor: TeamsActor; db: PeopleDb; tx: TransactionClient },
  assignmentId: string,
) {
  const [assignment, targets, allTargets] = await Promise.all([
    db.teamsAssignment.findFirst({
      include: { situation: { select: { title: true } }, training: { select: { title: true } } },
      where: { id: assignmentId },
    }),
    db.teamsAssignmentTarget.findMany({ where: { assignmentId } }),
    countTargets(tx, { assignmentId, organizationId: actor.organizationId }),
  ]);

  if (!assignment) {
    return notThere();
  }

  checkGiving(actor, assignment);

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
