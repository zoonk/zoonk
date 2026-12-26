import { asc, eq, tables } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { type Reads } from "../../access/open-door";
import { type SystemDb } from "../../access/system-db";
import { type Agreed, type Made, agreedSchema, madeSchema } from "./list-contract";

function listTouched(made: Made, agreed: Agreed | undefined): Set<string> {
  return new Set([
    ...made.added,
    ...[...made.changed, ...made.ended, ...(agreed?.change ?? [])].map(({ id }) => id),
    ...[...made.joined, ...made.left, ...made.promoted].map(({ personId }) => personId),
  ]);
}

/**
 * Two entries were one person, or one turns out to be two, so what a list did to either isn't there to take back
 * anymore. Every list from before that touched one leaves them as they are, and its undo says who.
 */
export async function leaveOutOfUndo(
  db: SystemDb,
  { goneId, keptId }: { goneId: string; keptId: string },
): Promise<void> {
  const lists = await db.query.teamsImports.findMany({
    orderBy: { id: "asc" },
    where: { kind: "people", made: { isNotNull: true } },
  });

  await inTurn(lists, async ({ id, made: saved, rows }) => {
    const made = madeSchema.safeParse(saved).data;
    const touched = made && listTouched(made, agreedSchema.safeParse(rows).data);

    if (made && (touched?.has(goneId) || touched?.has(keptId))) {
      await db
        .update(tables.teamsImports)
        .set({ made: { ...made, stays: [...made.stays, { goneId, keptId }] } })
        .where(eq(tables.teamsImports.id, id));
    }
  });
}

/** What's there to undo. */
export function withoutWhoStays(made: Made): Made {
  const stays = new Set(made.stays.flatMap(({ goneId, keptId }) => [goneId, keptId]));

  return {
    ...made,
    added: made.added.filter((id) => !stays.has(id)),
    changed: made.changed.filter(({ id }) => !stays.has(id)),
    ended: made.ended.filter(({ id }) => !stays.has(id)),
    joined: made.joined.filter(({ personId }) => !stays.has(personId)),
    left: made.left.filter(({ personId }) => !stays.has(personId)),
    promoted: made.promoted.filter(({ personId }) => !stays.has(personId)),
  };
}

/** By name, for each of these lists. */
export async function readWhoStays(
  db: Reads<"teamsPeople">,
  lists: readonly Made[],
): Promise<(made: Made) => string[]> {
  const people = await db.query.teamsPeople.findMany({
    columns: { id: true, name: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: {
      id: { in: lists.flatMap(({ stays }) => stays.map(({ keptId }) => keptId)) },
      leftOn: { isNull: true },
    },
  });

  return ({ stays }) => {
    const ids = new Set(stays.map(({ keptId }) => keptId));
    return people.filter(({ id }) => ids.has(id)).map(({ name }) => name);
  };
}
