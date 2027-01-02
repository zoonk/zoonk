import { type SystemDb } from "../access/system-db";

/** Whoever a giving is for today, with whoever still has it open. */
export async function findReachedPeople(db: SystemDb, assignmentId: string): Promise<string[]> {
  const assignment = await db.query.teamsAssignments.findFirst({
    where: { id: assignmentId },
    with: { targets: true },
  });

  if (!assignment) {
    return [];
  }

  const groupIds = assignment.targets.flatMap(({ groupId }) => groupId ?? []);
  const targets = assignment.targets.flatMap(({ personId }) => personId ?? []);

  const people = await db.query.teamsPeople.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: {
      leftOn: { isNull: true },
      stays: { toDay: { isNull: true } },
      ...(!assignment.forEveryone && {
        OR: [
          { id: { in: [...targets] } },
          { groups: { groupId: { in: [...groupIds] } } },
          { works: { assignmentId, doneOn: { isNull: true } } },
        ],
      }),
    },
  });

  return people.map(({ id }) => id);
}
