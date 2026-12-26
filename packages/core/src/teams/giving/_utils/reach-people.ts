import { type Filter, tables } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { type TeamsActor, holdsNeed } from "../../access/teams-actor";
import { notThere, refuse } from "../../access/teams-answer";
import { WORKS_THERE } from "../../people/_utils/find-by-name";
import { type GivenTo } from "./give-contract";

/** Whoever leads a team gives to that team and to its people. Everybody's only whoever runs the company's. */
export async function checkTargets(
  { actor, db }: { actor: Pick<TeamsActor, "leads" | "role">; db: PeopleDb },
  to: GivenTo,
): Promise<void> {
  if (to.kind === "everyone") {
    if (!holdsNeed(actor, "runs")) {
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
    db.$count(tables.teamsGroups, matching.teamsGroups({ id: { in: [...groupIds] } })),
    db.$count(
      tables.teamsPeople,
      matching.teamsPeople({ id: { in: [...personIds] }, leftOn: { isNull: true } }),
    ),
  ]);

  if (groups !== groupIds.length || people !== personIds.length) {
    notThere();
  }
}

/** Everybody it's for, whoever waits for the plan or their first day too. */
export function targetedWhere(to: GivenTo) {
  return {
    ...WORKS_THERE,
    ...(to.kind === "some" && {
      OR: [{ id: { in: [...to.personIds] } }, { groups: { groupId: { in: [...to.groupIds] } } }],
    }),
  } satisfies Filter<"teamsPeople">;
}

/** Whoever is in, so it's theirs at once. */
export function reachedWhere(to: GivenTo) {
  return {
    ...targetedWhere(to),
    stays: { toDay: { isNull: true } },
  } satisfies Filter<"teamsPeople">;
}

/** Whoever isn't in yet, so it's theirs as they come. */
export function arrivingWhere(to: GivenTo) {
  return {
    ...targetedWhere(to),
    NOT: { stays: { toDay: { isNull: true } } },
  } satisfies Filter<"teamsPeople">;
}
