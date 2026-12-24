import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { SCHOOL_AREAS, type SchoolArea } from "../access/areas";
import { setUpNewSchool } from "../access/in-schools";
import { getSchoolTag } from "../access/school-tags";
import { getSchoolCaller } from "../access/who";
import { readPersonName } from "../imports/read-person-name";
import { pickStages, toSchoolSearch } from "../official-schools/official-school";
import { findPlace } from "../places/find-place";

const MAX_TEXT = 120;
const text = z.string().trim().min(1).max(MAX_TEXT);

function isTimeZone(value: string): boolean {
  try {
    return Boolean(new Intl.DateTimeFormat("en", { timeZone: value }));
    // oxlint-disable-next-line zoonk/no-silent-catch -- `Intl` says so by throwing.
  } catch {
    return false;
  }
}

function isCountry(code: string): boolean {
  return new Intl.DisplayNames("en", { fallback: "none", type: "region" }).of(code) !== undefined;
}

const shared = {
  /** Made by the device, so a second tap opens the same school. */
  key: uuidSchema(),
  timeZone: z.string().refine((value) => isTimeZone(value)),
};

const inputSchema = z.discriminatedUnion("from", [
  z.strictObject({
    ...shared,
    /** They saw that someone opened it already, and want one of their own. */
    apart: z.boolean().default(false),
    from: z.literal("list"),
    officialSchoolId: uuidSchema(),
  }),
  z.strictObject({
    ...shared,
    from: z.literal("typed"),
    name: text,
    place: z
      .string()
      .regex(/^[A-Z]{2}$/u, { abort: true })
      .refine((code) => isCountry(code)),
    town: text,
  }),
  z.strictObject({
    ...shared,
    from: z.literal("alone"),
    name: text,
    place: z
      .string()
      .regex(/^[A-Z]{2}$/u, { abort: true })
      .refine((code) => isCountry(code)),
  }),
]);

export type OpenSchoolInput = z.input<typeof inputSchema>;
type Input = z.output<typeof inputSchema>;

type OpenSchoolAnswer =
  | { schoolId: string; status: "opened" }
  /**
   * Someone opened this one. `canOpenApart` is false once our team confirmed who answers for it, or while
   * nobody is in the one our team opened: its plan is there, and a second school wouldn't have it.
   */
  | { canOpenApart: boolean; isEmpty: boolean; name: string; schoolId: string; status: "taken" }
  | { status: "invalid" | "notFound" | "signedOut" };

type NewSchool = {
  isPublic: boolean | null;
  kind: "school" | "solo";
  name: string;
  officialNumber: string | null;
  officialSchoolId: string | null;
  place: string;
  settings: object;
  town: string | null;
};

type Taken = Extract<OpenSchoolAnswer, { status: "taken" }>;
type Found = NewSchool | Taken | { status: "notFound" };

async function findListed({
  apart,
  officialSchoolId,
  tx,
  userId,
}: {
  apart: boolean;
  officialSchoolId: string;
  tx: TransactionClient;
  userId: string;
}): Promise<Found> {
  // Two people opening the same school at once take turns here.
  await tx.$queryRaw`SELECT 1 FROM official_schools WHERE id = ${officialSchoolId}::uuid FOR UPDATE`;

  const listed = await tx.officialSchool.findUnique({
    include: {
      schools: {
        orderBy: [{ confirmedAt: { nulls: "last", sort: "asc" } }, { createdAt: "asc" }],
        select: { confirmedAt: true, id: true, logins: { select: { userId: true } }, name: true },
      },
    },
    where: { id: officialSchoolId },
  });

  if (!listed) {
    return { status: "notFound" };
  }

  const first = listed.schools.find(({ logins }) =>
    logins.every((login) => login.userId !== userId),
  );

  const isEmpty = first?.logins.length === 0;
  const canOpenApart = !first?.confirmedAt && !isEmpty;

  if (first && !(apart && canOpenApart)) {
    return { canOpenApart, isEmpty, name: first.name, schoolId: first.id, status: "taken" };
  }

  const { stages } = findPlace({ code: listed.place });

  return {
    isPublic: listed.isPublic,
    kind: "school",
    name: listed.name,
    officialNumber: listed.number,
    officialSchoolId,
    place: listed.place,
    settings: { place: { stages: pickStages({ offered: listed.stages, stages }) } },
    town: listed.town,
  };
}

async function findNew({
  input,
  tx,
  userId,
}: {
  input: Input;
  tx: TransactionClient;
  userId: string;
}): Promise<Found> {
  if (input.from === "list") {
    return findListed({ apart: input.apart, officialSchoolId: input.officialSchoolId, tx, userId });
  }

  return {
    isPublic: null,
    kind: input.from === "alone" ? "solo" : "school",
    name: input.name,
    officialNumber: null,
    officialSchoolId: null,
    place: input.place,
    settings: {},
    town: input.from === "typed" ? input.town : null,
  };
}

async function writeFirstPerson({
  account,
  id,
  kind,
  tx,
}: {
  account: { email: string; id: string; name: string };
  id: string;
  kind: NewSchool["kind"];
  tx: TransactionClient;
}): Promise<void> {
  const [mailbox = ""] = account.email.split("@");

  const name = readPersonName({ language: "en", text: account.name }) ?? {
    calledName: null,
    familyName: null,
    givenName: mailbox,
  };

  const personId = getHashedUuid(`${id} first person`);

  await setUpNewSchool({ id, tx }, async (db) => {
    await db.schoolPerson.createMany({
      data: { ...name, id: personId, searchName: toSchoolSearch(name.givenName, name.familyName) },
    });

    await db.schoolRole.createMany({
      data: { personId, reach: "school", role: kind === "solo" ? "teacherAlone" : "principal" },
    });
  });

  await tx.schoolLogin.createMany({ data: { personId, schoolId: id, userId: account.id } });
}

/**
 * Opens a practice space for whoever is signed in. It proves nothing about who runs the school: until our
 * team confirms who answers for its records, the database keeps first names or numbers there and no more.
 */
export async function openSchool(sent: OpenSchoolInput): Promise<OpenSchoolAnswer> {
  const [session, caller] = await Promise.all([getSession(), getSchoolCaller()]);

  if (!session || caller?.kind !== "adult") {
    return { status: "signedOut" };
  }

  const parsed = inputSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const input = parsed.data;
  const { userId } = caller;
  const id = getHashedUuid(`school ${userId} ${input.key}`);

  const answer = await prisma.$transaction(async (tx): Promise<OpenSchoolAnswer> => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))::text`;

    if (await tx.school.findUnique({ select: { id: true }, where: { id } })) {
      return { schoolId: id, status: "opened" };
    }

    const found = await findNew({ input, tx, userId });

    if ("status" in found) {
      return found;
    }

    await tx.organization.create({
      data: { id, kind: "school", name: found.name, slug: `school-${id}` },
    });

    await tx.school.create({ data: { ...found, id, timeZone: input.timeZone } });
    await writeFirstPerson({ account: session.user, id, kind: found.kind, tx });

    return { schoolId: id, status: "opened" };
  });

  if (answer.status === "opened") {
    const areas = Object.keys(SCHOOL_AREAS).filter(
      (area): area is SchoolArea => area in SCHOOL_AREAS,
    );

    revalidateCacheTags([
      getUserSessionCacheTag(userId),
      ...areas.map((area) => getSchoolTag({ area, schoolId: id })),
    ]);
  }

  return answer;
}
