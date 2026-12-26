import { asc } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor } from "../../access/teams-actor";
import { notThere, refuse } from "../../access/teams-answer";
import { type KnownPerson } from "../list/find-change";
import { droppedSchema } from "./list-contract";

/** `isFixed`: an owner's own name, email and number change by an owner's hand alone, whoever brings the list. */
async function readKnown(db: PeopleDb, { role }: Pick<TeamsActor, "role">): Promise<KnownPerson[]> {
  const people = await db.query.teamsPeople.findMany({
    where: { approvedAt: { isNotNull: true }, leftOn: { isNull: true } },
    with: { groups: { with: { group: { columns: { name: true } } } } },
  });

  return people.map(({ firstDay, groups, importId, ...person }) => ({
    email: person.email,
    firstDay: firstDay && toIsoDay(firstDay),
    // Whoever runs it was never on a list to begin with, and no list takes them out.
    fromList: importId !== null && (person.role === "learns" || person.role === "writes"),
    hasCome: person.userId !== null,
    id: person.id,
    isFixed: person.role === "owns" && role !== "owns",
    language: person.language,
    name: person.name,
    number: person.number,
    place: person.place,
    teams: groups.map(({ group }) => group.name),
  }));
}

async function readWhatsThere(db: PeopleDb, actor: Pick<TeamsActor, "role">) {
  const [known, groups, leading] = await Promise.all([
    readKnown(db, actor),
    db.query.teamsGroups.findMany({
      columns: { name: true },
      orderBy: (row) => [asc(row.name), asc(row.id)],
    }),
    db.query.teamsGroupPeople.findMany({
      where: { leads: true, person: { leftOn: { isNull: true } } },
      with: {
        group: { columns: { name: true } },
        person: { columns: { email: true, name: true } },
      },
    }),
  ]);

  return {
    known,
    leading: leading.map(({ group, person }) => ({ ...person, team: group.name })),
    teams: groups.map(({ name }) => name),
  };
}

/** One nobody has added yet, beside who's there already. */
export async function readListToAdd(
  db: PeopleDb,
  { actor, listId }: { actor: Pick<TeamsActor, "role">; listId: string },
) {
  const list = await db.query.teamsImports.findFirst({ where: { id: listId, kind: "people" } });

  if (list?.appliedAt) {
    return refuse("alreadyAdded");
  }

  const dropped = droppedSchema.safeParse(list?.rows);

  return list && dropped.success
    ? { dropped: dropped.data, list, there: await readWhatsThere(db, actor) }
    : notThere();
}
