import { type TeamsPerson, eq, tables } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor } from "../../access/teams-actor";
import { findListed } from "./find-listed";
import { findSameEntries } from "./same-entry";

/** Two people with names alike stay two, and nobody is asked of them again. */
export async function sayApart(
  db: PeopleDb,
  {
    listedIds,
    person,
  }: { listedIds: readonly string[]; person: Pick<TeamsPerson, "apartFrom" | "id"> },
): Promise<void> {
  await db
    .update(tables.teamsPeople)
    .set({ apartFrom: [...new Set([...person.apartFrom, ...listedIds])] })
    .where(eq(tables.teamsPeople.id, person.id));
}

/** Of whoever asks to join, as they were asked about: they're nobody on the list. */
export async function sayNobodyListed(
  db: PeopleDb,
  { actor, personIds }: { actor: TeamsActor; personIds: readonly string[] },
): Promise<void> {
  if (personIds.length === 0) {
    return;
  }

  const [people, listed] = await Promise.all([
    db.query.teamsPeople.findMany({ where: { id: { in: [...personIds] } } }),
    findListed(db, { actor }),
  ]);

  const same = findSameEntries(people, listed);

  await inTurn(people, (person) =>
    sayApart(db, { listedIds: (same.get(person.id) ?? []).map((one) => one.listed.id), person }),
  );
}
