import "server-only";
import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor } from "../../access/teams-actor";
import { notThere, refuse } from "../../access/teams-answer";

/** Somebody still here, for what changes their place. An owner's changes by an owner's hand alone. */
export async function findToChange(
  db: PeopleDb,
  { actor, personId }: { actor: Pick<TeamsActor, "role">; personId: string },
) {
  const person = await db.query.teamsPeople.findFirst({
    where: { id: personId, leftOn: { isNull: true } },
  });

  if (!person) {
    return notThere();
  }

  return person.role === "owns" && actor.role !== "owns" ? refuse("ownersOnly") : person;
}
