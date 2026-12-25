import "server-only";
import { randomUUID } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type TransactionClient, asc, db, matching, sql, tables } from "@zoonk/db";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type StaffSessionRefusal, getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { setUpNewSchool } from "../access/in-schools";
import { toSchoolTarget } from "../access/targets";
import { writeSchoolHistory } from "../history/write-history";
import { toSchoolSearch } from "../official-schools/official-school";
import { findPlace } from "../places/find-place";

const MAX_NAME = 120;
const MOST_FOUND = 100;
const SHORTEST_SEARCH = 3;

/** Official schools whose name or town has every word, as many as a town has. */
export async function findSchoolsToOpen(typed: string) {
  const staff = await getStaffSessionUser();
  const query = toSchoolSearch(typed).trim();

  if (staff.status !== "ready" || query.length < SHORTEST_SEARCH) {
    return [];
  }

  const found = await db.query.officialSchools.findMany({
    columns: { id: true, isPublic: true, name: true, place: true, town: true },
    limit: MOST_FOUND,
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { AND: query.split(" ").map((word) => ({ searchName: { like: `%${word}%` } })) },
    with: { schools: { columns: { id: true }, limit: 1 } },
  });

  return found.map(({ schools, ...school }) => ({
    ...school,
    isHere: schools.length > 0,
    timeZone: findPlace({ code: school.place }).timeZone ?? null,
  }));
}

export type SchoolToOpen = Awaited<ReturnType<typeof findSchoolsToOpen>>[number];

const inputSchema = z
  .strictObject({
    /** The network's, or the school's own when it's in no official list. */
    name: z.string().trim().min(1).max(MAX_NAME).nullable(),
    officialSchoolIds: z.array(uuidSchema()),
    place: z
      .string()
      .regex(/^[A-Z]{2}$/u)
      .nullable(),
    /** The request it answers, which becomes theirs. */
    requestId: uuidSchema().nullable(),
    timeZone: z.string().refine((zone) => isValidTimeZone(zone)),
  })
  .refine(
    ({ name, officialSchoolIds: { length }, place }) =>
      length === 1 || (name !== null && (length > 1 || place !== null)),
  );

type Input = z.output<typeof inputSchema>;

export type OpenCustomerResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | { schoolId: string; status: "opened" }
  | { names: string[]; status: "inAnotherNetwork" }
  | { status: "changed" | "invalid" };

type NewSchool = Omit<typeof tables.schools.$inferInsert, "id">;

async function createSchools(tx: TransactionClient, schools: NewSchool[]): Promise<string[]> {
  const rows = schools.map((school) => ({ ...school, id: randomUUID() }));

  if (rows.length === 0) {
    return [];
  }

  await tx
    .insert(tables.organizations)
    .values(rows.map(({ id, name }) => ({ id, kind: "school", name, slug: `school-${id}` })));

  await tx.insert(tables.schools).values(rows);
  return rows.map(({ id }) => id);
}

/** Of the schools opened from one official line, the confirmed one, or else the oldest. */
const FIRST_OPENED = {
  columns: { id: true, name: true, parentId: true },
  limit: 1,
  // PostgreSQL puts the ones with no date last.
  orderBy: (row: typeof tables.schools) => [asc(row.confirmedAt), asc(row.createdAt)],
} as const;

/** Each line with the school someone already opened from it, the confirmed one first. */
async function lockListed(tx: TransactionClient, ids: readonly string[]) {
  // In one order, and whoever opens the same lines at the same moment waits here.
  await tx.execute(
    sql`SELECT 1 FROM official_schools WHERE id = ANY (${sql.param(ids)}::uuid[]) ORDER BY id FOR UPDATE`,
  );

  return tx.query.officialSchools.findMany({
    where: { id: { in: [...ids] } },
    with: { schools: FIRST_OPENED },
  });
}

/** The schools already here that a new network would take in: of each official one, the one we'd use. */
async function findJoining(officialSchoolIds: readonly string[]): Promise<string[]> {
  if (officialSchoolIds.length < 2) {
    return [];
  }

  const lines = await db.query.officialSchools.findMany({
    columns: {},
    where: { id: { in: [...officialSchoolIds] } },
    with: { schools: FIRST_OPENED },
  });

  return lines.flatMap(({ schools }) => schools.map(({ id }) => id)).toSorted();
}

async function openTyped(
  tx: TransactionClient,
  { name, place, timeZone }: Pick<Input, "name" | "place" | "timeZone">,
): Promise<string> {
  const [id = ""] = await createSchools(tx, [
    { kind: "school", name: name ?? "", place: place ?? "", timeZone },
  ]);

  return id;
}

async function openListed(
  tx: TransactionClient,
  {
    input: { name, officialSchoolIds, timeZone },
    joining,
    staffId,
  }: { input: Input; joining: readonly string[]; staffId: string },
): Promise<OpenCustomerResult> {
  const lines = await lockListed(tx, officialSchoolIds);
  const [first] = lines;

  if (!first || lines.length < new Set(officialSchoolIds).size) {
    return { status: "invalid" };
  }

  const isNetwork = lines.length > 1;
  const already = lines.flatMap(({ schools }) => schools);
  const taken = already.filter(({ parentId }) => parentId !== null);

  if (isNetwork && taken.length > 0) {
    return { names: taken.map((school) => school.name), status: "inAnotherNetwork" };
  }

  const joinedIds = isNetwork ? already.map(({ id }) => id).toSorted() : [];

  // Somebody opened one of them since the passkey, which signed the ones it named.
  if (joinedIds.join(",") !== joining.join(",")) {
    return { status: "changed" };
  }

  const [networkId = null] = isNetwork
    ? await createSchools(tx, [
        { kind: "network", name: name ?? "", place: first.place.slice(0, 2), timeZone },
      ])
    : [];

  const created = await createSchools(
    tx,
    lines
      .filter(({ schools }) => schools.length === 0)
      .map(({ id, isPublic, name: listedName, number, place }) => ({
        isPublic,
        kind: "school",
        name: listedName,
        officialNumber: number,
        officialSchoolId: id,
        parentId: networkId,
        place,
        timeZone,
      })),
  );

  if (networkId) {
    await tx
      .update(tables.schools)
      .set({ parentId: networkId })
      .where(matching.schools({ id: { in: joinedIds }, parentId: { isNull: true } }));

    for (const id of joinedIds) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await writeJoined({ id, networkId, staffId, tx });
    }
  }

  const schoolId = networkId ?? already[0]?.id ?? created[0];
  return schoolId ? { schoolId, status: "opened" } : { status: "invalid" };
}

/**
 * A network's office can read its schools, so each one that was here already keeps in its history that we put
 * it there. Saved with the change, or neither is.
 */
async function writeJoined({
  id,
  networkId,
  staffId,
  tx,
}: {
  id: string;
  networkId: string;
  staffId: string;
  tx: TransactionClient;
}): Promise<void> {
  await setUpNewSchool({ id, tx }, (client) =>
    writeSchoolHistory({
      db: client,
      entry: {
        action: "change",
        actor: null,
        after: { networkId, schoolId: id, staffId },
        area: "roles",
        before: null,
        capability: "joinNetwork",
        target: toSchoolTarget(id),
      },
    }),
  );
}

/**
 * Opens a school, or a network with its schools, for somebody we agreed with and who may have no account yet.
 * They're practice spaces until we know who answers for their records.
 *
 * Putting a school that's already here in a network takes a passkey, since the network's office can then
 * read it. Our yes stands for both sides'.
 */
export async function openSchoolCustomer({
  approval,
  sent,
}: {
  approval?: PasskeyAssertion;
  sent: unknown;
}): Promise<OpenCustomerResult> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const parsed = inputSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const input = parsed.data;
  const { officialSchoolIds, requestId } = input;

  const joining = await findJoining(officialSchoolIds);

  if (joining.length > 0) {
    const gate = await approveStaffWrite({
      approval,
      write: {
        input: JSON.stringify(input),
        joining: JSON.stringify(joining),
        kind: "openSchoolCustomer",
      },
    });

    if (gate.status !== "ready") {
      return gate;
    }
  }

  return db.transaction(async (tx): Promise<OpenCustomerResult> => {
    const opened =
      officialSchoolIds.length > 0
        ? await openListed(tx, { input, joining, staffId: staff.userId })
        : { schoolId: await openTyped(tx, input), status: "opened" as const };

    if (requestId && opened.status === "opened") {
      await tx
        .update(tables.organizationContracts)
        .set({ organizationId: opened.schoolId })
        .where(
          matching.organizationContracts({
            id: requestId,
            organizationId: { isNull: true },
            product: "schools",
            state: "asked",
          }),
        );
    }

    return opened;
  });
}
