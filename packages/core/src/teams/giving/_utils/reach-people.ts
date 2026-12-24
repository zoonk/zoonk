import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor } from "../../access/teams-actor";
import { notThere, refuse } from "../../access/teams-answer";
import { type GivenTo } from "./give-contract";

/** Whoever leads a team gives to that team and to its people. Everybody's only whoever runs the company's. */
export async function checkTargets(
  { actor, db }: { actor: Pick<TeamsActor, "role">; db: PeopleDb },
  to: GivenTo,
): Promise<void> {
  if (to.kind === "everyone") {
    if (actor.role !== "runs" && actor.role !== "owns") {
      refuse("everyoneIsTheirs");
    }

    return;
  }

  const groupIds = [...new Set(to.groupIds)];
  const personIds = [...new Set(to.personIds)];

  if (groupIds.length + personIds.length === 0) {
    refuse("nobody");
  }

  const [groups, people] = await Promise.all([
    db.teamsGroup.count({ where: { id: { in: groupIds } } }),
    db.teamsPerson.count({ where: { id: { in: personIds }, leftOn: null } }),
  ]);

  if (groups !== groupIds.length || people !== personIds.length) {
    notThere();
  }
}

/** Of the people this person reaches, whoever works there and is in one of these. */
export function reachedWhere(to: GivenTo) {
  return {
    approvedAt: { not: null },
    leftOn: null,
    stays: { some: { toDay: null } },
    ...(to.kind === "some" && {
      OR: [{ id: { in: to.personIds } }, { groups: { some: { groupId: { in: to.groupIds } } } }],
    }),
  };
}
