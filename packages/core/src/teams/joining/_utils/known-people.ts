import { z } from "zod";
import { type PeopleDb } from "../../access/company-db";
import { type KnownPerson } from "../list/plan-list";
import { listedSchema } from "./list-contract";

export function toDay(date: Date | null): string | null {
  return date && date.toISOString().slice(0, "YYYY-MM-DD".length);
}

export async function readKnown(db: PeopleDb): Promise<KnownPerson[]> {
  const people = await db.teamsPerson.findMany({
    include: { groups: { include: { group: { select: { name: true } } } } },
    where: { approvedAt: { not: null }, leftOn: null },
  });

  return people.map(({ firstDay, groups, importId, ...person }) => ({
    email: person.email,
    firstDay: toDay(firstDay),
    // Whoever runs it was never on a list to begin with, and no list takes them out.
    fromList: importId !== null && (person.role === "learns" || person.role === "writes"),
    id: person.id,
    language: person.language,
    name: person.name,
    number: person.number,
    place: person.place,
    teams: groups.map(({ group }) => group.name),
  }));
}

export async function findOpenList(db: PeopleDb, listId: string) {
  const list = await db.teamsImport.findFirst({ where: { id: listId, kind: "people" } });
  const listed = z.array(listedSchema).safeParse(list?.rows);
  return list && listed.success ? { list, listed: listed.data } : null;
}
