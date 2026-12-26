import { asc } from "@zoonk/db";
import { type Reads } from "../../access/open-door";
import { type Made } from "./list-contract";

function listTouched({ added, changed, ended, joined, left, promoted }: Made): Set<string> {
  return new Set([
    ...added,
    ...[...changed, ...ended].map(({ id }) => id),
    ...[...joined, ...left, ...promoted].map(({ personId }) => personId),
  ]);
}

/**
 * Whoever's two entries became one after a list was started is left as they are by its undo, whatever it did to either
 * and whichever of its lots did it. `since` is when the first of the lists was started.
 */
export async function readWhoStays(
  db: Reads<"teamsPeople">,
  since: Date,
): Promise<(list: { made: Made; startedAt: Date }) => { made: Made; names: string[] }> {
  const people = await db.query.teamsPeople.findMany({
    columns: { becameOneAt: true, id: true, name: true, wasAlso: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { becameOneAt: { gt: since } },
  });

  return ({ made, startedAt }) => {
    const theirs = people
      .filter(({ becameOneAt }) => becameOneAt && becameOneAt > startedAt)
      .map(({ id, name, wasAlso }) => ({ ids: [id, ...wasAlso], name }));

    const touched = listTouched(made);
    const stays = new Set(theirs.flatMap(({ ids }) => ids));

    return {
      made: {
        ...made,
        added: made.added.filter((id) => !stays.has(id)),
        changed: made.changed.filter(({ id }) => !stays.has(id)),
        ended: made.ended.filter(({ id }) => !stays.has(id)),
        joined: made.joined.filter(({ personId }) => !stays.has(personId)),
        left: made.left.filter(({ personId }) => !stays.has(personId)),
        promoted: made.promoted.filter(({ personId }) => !stays.has(personId)),
      },
      names: theirs.filter(({ ids }) => ids.some((id) => touched.has(id))).map(({ name }) => name),
    };
  };
}
