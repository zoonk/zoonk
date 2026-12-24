import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { openTogether } from "@zoonk/db/open-together";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type OpenSchool } from "./school-facts";

type SchoolModel = {
  [Model in keyof TransactionClient]: TransactionClient[Model] extends {
    fields: { schoolId: unknown };
  }
    ? Model
    : never;
}[keyof TransactionClient];

/** Only a school's tables: lessons, skills and accounts are read before or after, never inside. */
export type SchoolsDb = Pick<
  TransactionClient,
  | "$executeRaw"
  | "$queryRaw"
  | "certificate"
  | "lessonPin"
  | "officialSchool"
  | "school"
  | "organizationContract"
  | SchoolModel
>;

type Reach = { change?: OpenSchool; read: readonly string[] };

type Named = Reach & { isReadOnly?: boolean };

const NAME_SCHOOLS = `
  SELECT set_config('app.school_ids', $1::uuid[]::text, true),
    set_config('app.school_id', $2, true),
    set_config('app.keeps_records', $3, true),
    set_config('role', 'zoonk_schools', true),
    CASE WHEN $4 THEN set_config('transaction_read_only', 'on', true) END`;

/**
 * Names the schools a transaction reads, and the one it may change. The settings and the role end with the
 * transaction, so the pooled connection goes back as it was.
 */
function toNames({
  change,
  isReadOnly = false,
  read,
}: Named): [ids: string[], change: string, keepsRecords: string, isReadOnly: boolean] {
  if (change?.id === SHARED_LIBRARY) {
    throw new Error("The shared library isn't a school: use changeSharedLibrary.");
  }

  const ids = [...new Set(change ? [...read, change.id] : read)];
  return [ids, change?.id ?? "", change?.keepsRecords ? "on" : "off", isReadOnly];
}

type Opening = { read: readonly string[]; timeout?: number; writes: boolean };

export type OpenedSchools = {
  db: SchoolsDb;
  /** From here on only this school is there to read, and to change when the transaction writes. */
  narrow: (school: OpenSchool) => Promise<void>;
};

function openTransaction<T>(
  { reach, timeout, writes }: { reach: Reach; timeout?: number; writes: boolean },
  run: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  const names = toNames({ ...reach, isReadOnly: !writes });

  return openTogether(
    { isReadOnly: !writes, settings: { text: NAME_SCHOOLS, values: names } },
    (opening) =>
      prisma.$transaction(
        async (tx) => {
          // Nothing runs before its schools are named, even if they didn't go with the BEGIN.
          if (!opening.isSent) {
            await tx.$executeRawUnsafe(NAME_SCHOOLS, ...names);
          }

          const result = await run(tx);

          // Postgres turns the commit of a failed transaction into a rollback and says nothing, so code that
          // caught a query's error would answer "saved". This asks once more, and a failed one throws.
          if (writes) {
            await tx.$executeRaw`SELECT 1`;
          }

          return result;
        },
        { timeout },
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
        const names = toNames({ read: [school.id], ...(writes && { change: school }) });
        await tx.$executeRawUnsafe(NAME_SCHOOLS, ...names);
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
  run: (db: SchoolsDb) => Promise<T>,
): Promise<T> {
  return openTransaction({ reach, timeout, writes: Boolean(reach.change) }, run);
}

/**
 * The first rows of a school made in this same transaction, which has nobody to check yet. It's a practice
 * space, whatever is written. The ordinary connection's rights come back after.
 */
export async function setUpNewSchool(
  { id, tx }: { id: string; tx: TransactionClient },
  run: (db: SchoolsDb) => Promise<void>,
): Promise<void> {
  await tx.$executeRaw`
    SELECT set_config('app.school_ids', ${[id]}::uuid[]::text, true),
      set_config('app.school_id', ${id}, true), set_config('app.keeps_records', 'off', true),
      set_config('role', 'zoonk_schools', true)`;

  await run(tx);

  await tx.$executeRaw`
    SELECT set_config('role', 'none', true), set_config('app.school_id', '', true),
      set_config('app.school_ids', '{}', true)`;
}
