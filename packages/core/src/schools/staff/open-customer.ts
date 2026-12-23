import "server-only";
import { randomUUID } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type SchoolCreateManyInput, type TransactionClient, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type StaffSessionRefusal, getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { toSchoolTarget } from "../access/targets";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";

const MAX_NAME = 120;
const MOST_FOUND = 100;
const SHORTEST_SEARCH = 3;

/** Official schools whose name or town has every word, as many as a town has. */
export async function findSchoolsToOpen(typed: string) {
  const staff = await getStaffSessionUser();
  const query = normalizeString(typed);

  if (staff.status !== "ready" || query.length < SHORTEST_SEARCH) {
    return [];
  }

  const found = await prisma.officialSchool.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      _count: { select: { schools: true } },
      id: true,
      isPublic: true,
      name: true,
      place: true,
      town: true,
    },
    take: MOST_FOUND,
    where: { AND: query.split(" ").map((word) => ({ searchName: { contains: word } })) },
  });

  return found.map(({ _count, ...school }) => ({ ...school, isHere: _count.schools > 0 }));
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

type NewSchool = Omit<SchoolCreateManyInput, "id">;

async function createSchools(tx: TransactionClient, schools: NewSchool[]): Promise<string[]> {
  const rows = schools.map((school) => ({ ...school, id: randomUUID() }));

  await tx.organization.createMany({
    data: rows.map(({ id, name }) => ({ id, kind: "school", name, slug: `school-${id}` })),
  });

  await tx.school.createMany({ data: rows });
  return rows.map(({ id }) => id);
}

type OpenedListed =
  | Exclude<OpenCustomerResult, { status: "opened" }>
  | { joinedIds: string[]; schoolId: string; status: "opened" };

/** Each line with the school someone already opened from it, the confirmed one first. */
async function lockListed(tx: TransactionClient, ids: readonly string[]) {
  // In one order, and whoever opens the same lines at the same moment waits here.
  await tx.$queryRaw`SELECT 1 FROM official_schools WHERE id = ANY (${ids}::uuid[]) ORDER BY id FOR UPDATE`;

  return tx.officialSchool.findMany({
    include: {
      schools: {
        orderBy: [{ confirmedAt: { nulls: "last", sort: "asc" } }, { createdAt: "asc" }],
        select: { id: true, name: true, parentId: true },
        take: 1,
      },
    },
    where: { id: { in: [...ids] } },
  });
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
  { input: { name, officialSchoolIds, timeZone }, mayJoin }: { input: Input; mayJoin: boolean },
): Promise<OpenedListed> {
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

  if (isNetwork && already.length > 0 && !mayJoin) {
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
    await tx.school.updateMany({
      data: { parentId: networkId },
      where: { id: { in: already.map(({ id }) => id) }, parentId: null },
    });
  }

  const schoolId = networkId ?? already[0]?.id ?? created[0];
  const joinedIds = networkId ? already.map(({ id }) => id) : [];
  return schoolId ? { joinedIds, schoolId, status: "opened" } : { status: "invalid" };
}

/** A network's office can read its schools, so each one that was here already sees that we put it there. */
async function tellJoined({ joinedIds, networkId }: { joinedIds: string[]; networkId: string }) {
  await Promise.all(
    joinedIds.map((id) =>
      workInSchool(id, ({ db }) =>
        writeSchoolHistory({
          db,
          entry: {
            action: "change",
            actor: null,
            after: { networkId, schoolId: id },
            area: "roles",
            before: null,
            capability: "joinNetwork",
            target: toSchoolTarget(id),
          },
        }),
      ),
    ),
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

  const mayJoin =
    officialSchoolIds.length > 1 &&
    (await prisma.school.count({ where: { officialSchoolId: { in: officialSchoolIds } } })) > 0;

  if (mayJoin) {
    const gate = await approveStaffWrite({
      approval,
      write: { input: JSON.stringify(input), kind: "openSchoolCustomer" },
    });

    if (gate.status !== "ready") {
      return gate;
    }
  }

  const result = await prisma.$transaction(async (tx): Promise<OpenedListed> => {
    const opened =
      officialSchoolIds.length > 0
        ? await openListed(tx, { input, mayJoin })
        : { joinedIds: [], schoolId: await openTyped(tx, input), status: "opened" as const };

    if (requestId && opened.status === "opened") {
      await tx.organizationContract.updateMany({
        data: { organizationId: opened.schoolId },
        where: { id: requestId, organizationId: null, product: "schools", state: "asked" },
      });
    }

    return opened;
  });

  if (result.status !== "opened") {
    return result;
  }

  const { joinedIds, schoolId } = result;
  await tellJoined({ joinedIds, networkId: schoolId });
  return { schoolId, status: "opened" };
}
