import "server-only";
import { type SQL, type TransactionClient, db, sql, type tables } from "@zoonk/db";
import { openTogether } from "@zoonk/db/open-together";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type OpenSchool } from "./school-facts";

type Tables = TransactionClient["query"];

type SchoolTable = {
  [Name in keyof Tables]: (typeof tables)[Name] extends { schoolId: unknown } ? Name : never;
}[keyof Tables];

/** Reads through `query` see only tables this names. */
export type ReadsOf<Name extends keyof Tables> = Pick<
  TransactionClient,
  "$count" | "delete" | "execute" | "insert" | "select" | "selectDistinctOn" | "update"
> & { query: Pick<Tables, Name> };

/**
 * Only a school's tables: lessons, skills and accounts are read before or after, never inside. The type holds
 * back reads through `query`, and the role the transaction runs as holds back everything else.
 */
export type SchoolsDb = ReadsOf<
  | "certificates"
  | "lessonPins"
  | "officialSchools"
  | "organizationContracts"
  | "schools"
  | SchoolTable
>;

type Reach = { change?: OpenSchool; read: readonly string[] };

type Named = Reach & { isReadOnly?: boolean };

/**
 * Names the schools a transaction reads, and the one it may change. The settings and the role end with the
 * transaction, so the pooled connection goes back as it was.
 */
function nameSchools({ change, isReadOnly = false, read }: Named): SQL {
  if (change?.id === SHARED_LIBRARY) {
    throw new Error("The shared library isn't a school: use changeSharedLibrary.");
  }

  const ids = [...new Set(change ? [...read, change.id] : read)];

  return sql`
    SELECT set_config('app.school_ids', ${sql.param(ids)}::uuid[]::text, true),
      set_config('app.school_id', ${change?.id ?? ""}, true),
      set_config('app.keeps_records', ${change?.keepsRecords ? "on" : "off"}, true),
      set_config('app.admits_students', ${change?.admitsStudents ? "on" : "off"}, true),
      set_config('role', 'zoonk_schools', true),
      CASE WHEN ${isReadOnly} THEN set_config('transaction_read_only', 'on', true) END`;
}

type Opening = { read: readonly string[]; timeout?: number; writes: boolean };

export type OpenedSchools = {
  db: SchoolsDb;
  /** From here on only this school is there to read, and to change when the transaction writes. */
  narrow: (school: OpenSchool) => Promise<void>;
  /** The same for several, to read alone. */
  narrowTo: (schoolIds: readonly string[]) => Promise<void>;
};

function openTransaction<T>(
  { reach, timeout, writes }: { reach: Reach; timeout?: number; writes: boolean },
  run: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  const settings = nameSchools({ ...reach, isReadOnly: !writes });

  return openTogether({ isReadOnly: !writes, settings }, (opening) =>
    db.transaction(
      async (tx) => {
        // Nothing runs before its schools are named, even if they didn't go with the BEGIN.
        if (!opening.isSent) {
          await tx.execute(settings);
        }

        const result = await run(tx);

        // Postgres turns the commit of a failed transaction into a rollback and says nothing, so code that
        // caught a query's error would answer "saved". This asks once more, and a failed one throws.
        if (writes) {
          await tx.execute(sql`SELECT 1`);
        }

        return result;
      },
      { timeoutMs: timeout },
    ),
  );
}

/**
 * For the runner, which learns whose school it is only after it finds what was asked about. Until it
 * narrows, nothing can be written.
 */
export function openSchools<T>(
  { read, timeout, writes }: Opening,
  run: (opened: OpenedSchools) => Promise<T>,
): Promise<T> {
  return openTransaction({ reach: { read }, timeout, writes }, (tx) =>
    run({
      db: tx,
      narrow: async (school) => {
        await tx.execute(nameSchools({ read: [school.id], ...(writes && { change: school }) }));
      },
      narrowTo: async (schoolIds) => {
        await tx.execute(nameSchools({ isReadOnly: true, read: schoolIds }));
      },
    }),
  );
}

/**
 * The one way to a school's records. A read sees the schools it names, and a change touches only the one
 * it names, whatever the query says. Without `change`, nothing can be written.
 *
 * A person's request comes through the runner, and a workflow's step through `workInSchool`.
 */
export function inSchools<T>(
  { timeout, ...reach }: Reach & { timeout?: number },
  run: (client: SchoolsDb) => Promise<T>,
): Promise<T> {
  return openTransaction({ reach, timeout, writes: Boolean(reach.change) }, run);
}

/**
 * What a school's change may never write itself, such as which town a school is in: with the ordinary connection's
 * rights, in the same transaction, so it's saved with the change and its history or not at all. The school's rights
 * come back after. Whoever calls this has checked what the change found, not only what was sent.
 */
export async function besideSchools<T>(
  client: SchoolsDb,
  run: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  const [named] = (
    await client.execute<{ admits: string | null; id: string; ids: string; keeps: string }>(sql`
    SELECT current_setting('app.school_id') AS id, current_setting('app.school_ids') AS ids,
      current_setting('app.keeps_records') AS keeps, current_setting('app.admits_students', true) AS admits,
      set_config('role', 'none', true)`)
  ).rows;

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Every `SchoolsDb` is a transaction, typed down.
  const result = await run(client as TransactionClient);

  // `run` may have written in another school's records.
  await client.execute(sql`
    SELECT set_config('app.school_ids', ${named?.ids ?? "{}"}, true), set_config('app.school_id', ${named?.id ?? ""}, true),
      set_config('app.keeps_records', ${named?.keeps ?? "off"}, true),
      set_config('app.admits_students', ${named?.admits ?? "off"}, true), set_config('role', 'zoonk_schools', true)`);

  return result;
}

/**
 * The first rows of a school made in this same transaction, which has nobody to check yet. It's a practice
 * space, whatever is written. The ordinary connection's rights come back after.
 */
export async function setUpNewSchool(
  { id, tx }: { id: string; tx: TransactionClient },
  run: (client: SchoolsDb) => Promise<void>,
): Promise<void> {
  await tx.execute(sql`
    SELECT set_config('app.school_ids', ${sql.param([id])}::uuid[]::text, true),
      set_config('app.school_id', ${id}, true), set_config('app.keeps_records', 'off', true),
      set_config('app.admits_students', 'off', true),
      set_config('role', 'zoonk_schools', true)`);

  await run(tx);

  await tx.execute(sql`
    SELECT set_config('role', 'none', true), set_config('app.school_id', '', true),
      set_config('app.school_ids', '{}', true)`);
}
