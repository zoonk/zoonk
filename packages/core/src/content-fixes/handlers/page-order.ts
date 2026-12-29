import { type TransactionClient } from "@zoonk/db";
import { type FixUnit } from "../_utils/resolved-change";
import { collectionHandler, collectionIds } from "./collection-handler";

type Placed = {
  id: string;
  /** Rows of different lists never trade places. */
  list: string;
  position: number | null;
};

/** The named rows trade places among themselves, and every other one stays where it is. */
function trade(all: readonly string[], named: readonly string[]): string[] {
  const asked = new Set(named);
  const queue = [...named];
  return all.map((id) => (asked.has(id) ? (queue.shift() ?? id) : id));
}

/** Puts part of a company's page in order, for every language. */
export function orderHandler<Model extends string, Op extends string>(spec: {
  /** Taken by whatever adds rows to these lists too, so an order never misses one of them. */
  lock?: (tx: TransactionClient, organizationId: string) => Promise<unknown>;
  model: Model;
  op: Op;
  /** Whose rows they are, from the id a change names. */
  owner: (
    db: TransactionClient,
    id: string,
  ) => Promise<{ organizationId: string; unit: FixUnit } | undefined>;
  place: (tx: TransactionClient, row: { id: string; position: number }) => Promise<unknown>;
  /** Every row, hidden and archived ones included, in the order they're in. */
  read: (db: TransactionClient, owner: { id: string; organizationId: string }) => Promise<Placed[]>;
  /** What's wrong with ids that aren't one list. */
  problem: string;
  rules: string;
  table: string;
}) {
  return collectionHandler({
    audience: "company",
    load: async (db, id, after) => {
      const owner = await spec.owner(db, id);

      if (!owner) {
        return;
      }

      const asked = collectionIds.parse(after);
      const rows = await spec.read(db, { id, organizationId: owner.organizationId });
      const named = rows.filter((row) => asked.includes(row.id));
      const isOneList = new Set(named.map(({ list }) => list)).size < 2;

      return {
        before: named.map((row) => row.id),
        problem: named.length === asked.length && isOneList ? undefined : spec.problem,
        roots: {},
        unit: owner.unit,
      };
    },
    model: spec.model,
    op: spec.op,
    rules: spec.rules,
    schema: collectionIds,
    table: spec.table,
    write: async (tx, id, after) => {
      const owner = await spec.owner(tx, id);

      if (!owner) {
        return;
      }

      const { organizationId } = owner;
      await spec.lock?.(tx, organizationId);

      const named = collectionIds.parse(after);
      const rows = await spec.read(tx, { id, organizationId });
      const list = rows.find((row) => row.id === named[0])?.list;
      const places = rows.filter((row) => row.list === list);

      const order = trade(
        places.map((row) => row.id),
        named,
      );

      const now = new Map(places.map((row) => [row.id, row.position]));
      let last = -1;

      for (const [index, rowId] of order.entries()) {
        // Two that share a place part here, so the order is the one asked for.
        const position = Math.max(places[index]?.position ?? 0, last + 1);
        last = position;

        if (now.get(rowId) !== position) {
          // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
          await spec.place(tx, { id: rowId, position });
        }
      }
    },
  });
}
