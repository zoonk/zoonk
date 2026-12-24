import "server-only";
import { type SystemDb } from "../../access/system-db";
import { findLeadsOf } from "../../people/_utils/find-leads";
import { type PathThing } from "../path-contract";
import { type GivenRow, readGivenRows } from "./month-rows";

export type Who = { as: "buddy" | "lead" | "person"; id: string; name: string };

type AskedWork = {
  assignment: { checkerId: string | null; pathId: string | null };
  assignmentId: string;
  id: string;
  personId: string;
};

export type MonthPlace = { given: GivenRow; who: Who | null };

function whoOf(thing: PathThing) {
  return "who" in thing ? thing.who : null;
}

/**
 * Where each of these is in a first month and who the row names, as it is today: a new lead or another buddy has
 * the rows that say "whoever leads them" or "their buddy" from then on. What isn't of a month isn't here.
 */
export async function findPlaces(
  db: SystemDb,
  works: readonly AskedWork[],
): Promise<Map<string, MonthPlace>> {
  const rows = await readGivenRows(
    db,
    works.map(({ assignment }) => assignment),
  );

  const placed = works.flatMap((work) => {
    const given = rows.get(work.assignmentId);
    return given ? [{ given, who: whoOf(given.row.thing), work }] : [];
  });

  if (placed.every(({ who }) => who === null)) {
    return new Map(placed.map(({ given, work }) => [work.id, { given, who: null }]));
  }

  const personIds = [...new Set(placed.map(({ work }) => work.personId))];

  const [people, checkers, leads] = await Promise.all([
    db.teamsPerson.findMany({
      select: { buddy: { select: { id: true, leftOn: true, name: true } }, id: true },
      where: { id: { in: personIds } },
    }),
    db.teamsPerson.findMany({
      select: { id: true, name: true },
      where: { id: { in: placed.flatMap(({ work }) => work.assignment.checkerId ?? []) } },
    }),
    findLeadsOf(db, personIds),
  ]);

  const toWho = ({ who, work }: (typeof placed)[number]): Who | null => {
    if (!who) {
      return null;
    }

    const buddy = people.find(({ id }) => id === work.personId)?.buddy;
    const [lead] = leads.get(work.personId) ?? [];
    const named = checkers.find(({ id }) => id === work.assignment.checkerId);

    if (who.kind === "person" && named && named.id !== work.personId) {
      return { as: "person", ...named };
    }

    if (who.kind === "buddy" && buddy && !buddy.leftOn) {
      return { as: "buddy", id: buddy.id, name: buddy.name };
    }

    // Nobody is their buddy yet, or whoever was named left with nobody after them.
    return lead ? { as: "lead", ...lead } : null;
  };

  return new Map(placed.map((each) => [each.work.id, { given: each.given, who: toWho(each) }]));
}
