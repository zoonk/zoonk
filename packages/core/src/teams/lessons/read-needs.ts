import "server-only";
import { findRequirement } from "../../requirements/requirements";
import { type OwnDb } from "../access/own-db";
import { listNeeds } from "../work/_utils/list-needs";
import { type WorkNeed } from "../work/work-facts";
import { type OpenedCourse } from "./given";

/** What a course still asks of somebody, in order, by the same rule that ends it. */
export async function readNeeds(
  db: OwnDb,
  { lessons, training, work }: OpenedCourse,
): Promise<WorkNeed[]> {
  if (!work || work.doneOn) {
    return [];
  }

  const [assignment, company, situation] = await Promise.all([
    db.teamsAssignment.findFirst({ where: { id: work.assignmentId } }),
    db.teamsCompany.findFirst(),
    training.situationId
      ? db.teamsSituation.findFirst({ where: { id: training.situationId } })
      : null,
  ]);

  return listNeeds({
    assignment: { checkerId: assignment?.checkerId ?? null },
    card: training.cardId ? findRequirement(training.cardId) : null,
    channels: situation?.channels ?? null,
    company: { callsOn: company?.callsOn ?? false, chatsOn: company?.chatsOn ?? false },
    hasEditions: lessons.length > 0,
    isTicked: false,
    parts: lessons.flatMap(({ part }) => part ?? []),
    training,
    work: { ...work, confirmedById: null },
  });
}
