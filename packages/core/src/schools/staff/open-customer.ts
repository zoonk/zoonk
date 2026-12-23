import "server-only";
import { randomUUID } from "node:crypto";
import { type SchoolCreateManyInput, type TransactionClient, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type StaffSessionRefusal, getStaffSessionUser } from "../../staff/_utils/staff-session";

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

  return prisma.officialSchool.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, isPublic: true, name: true, place: true, town: true },
    take: MOST_FOUND,
    where: { AND: query.split(" ").map((word) => ({ searchName: { contains: word } })) },
  });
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
  | { schoolId: string; status: "opened" }
  | { names: string[]; status: "inAnotherNetwork" }
  | { status: "invalid" };

type NewSchool = Omit<SchoolCreateManyInput, "id">;

async function createSchools(tx: TransactionClient, schools: NewSchool[]): Promise<string[]> {
  const rows = schools.map((school) => ({ ...school, id: randomUUID() }));

  await tx.organization.createMany({
    data: rows.map(({ id, name }) => ({ id, kind: "school", name, slug: `school-${id}` })),
  });

  await tx.school.createMany({ data: rows });
  return rows.map(({ id }) => id);
}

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
  { name, officialSchoolIds, timeZone }: Input,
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
  return schoolId ? { schoolId, status: "opened" } : { status: "invalid" };
}

/**
 * Opens a school, or a network with its schools, for somebody we agreed with and who may have no account yet.
 * They're practice spaces until we know who answers for their records.
 */
export async function openSchoolCustomer(sent: unknown): Promise<OpenCustomerResult> {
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

  return prisma.$transaction(async (tx): Promise<OpenCustomerResult> => {
    const result =
      officialSchoolIds.length > 0
        ? await openListed(tx, input)
        : { schoolId: await openTyped(tx, input), status: "opened" as const };

    if (requestId && result.status === "opened") {
      await tx.organizationContract.updateMany({
        data: { organizationId: result.schoolId },
        where: { id: requestId, organizationId: null, product: "schools", state: "asked" },
      });
    }

    return result;
  });
}
