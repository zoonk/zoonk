import "server-only";
import { type TransactionClient, asc, db, sql, tables } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { AREA_NAMES } from "../access/areas";
import { setUpNewSchool } from "../access/in-schools";
import { getSchoolTag } from "../access/school-tags";
import { getSignedInAdult } from "../access/signed-in-adult";
import { beginTrial } from "../billing/start-trial";
import { readPersonName } from "../imports/read-person-name";
import { toSchoolSearch } from "../official-schools/official-school";
import { findPlace } from "../places/find-place";
import { startUniversity } from "../places/university";
import { toListedSchool } from "./create-schools";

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

const country = z
  .string()
  .regex(/^[A-Z]{2}$/u, { abort: true })
  .refine((code) => isCountry(code));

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
    /** A university or a college, where everyone who studies is a grown-up. */
    isUniversity: z.boolean().default(false),
    name: text,
    place: country,
    town: text,
  }),
  z.strictObject({
    ...shared,
    from: z.literal("alone"),
    /** They teach at a university or a college, where everyone who studies is a grown-up. */
    isUniversity: z.boolean().default(false),
    name: text,
    place: country,
  }),
]);

export type OpenSchoolInput = z.input<typeof inputSchema>;
type Input = z.output<typeof inputSchema>;

type OpenSchoolAnswer =
  | { schoolId: string; status: "opened" }
  /**
   * Someone opened this one. `canOpenApart` is false once our team confirmed who answers for it, or while
   * nobody is in the one our team opened: its plan is there, and a second school wouldn't have it. A town's that
   * nobody is in holds nobody back: the town can ask the second one, and its yes takes the empty one's place.
   */
  | { canOpenApart: boolean; isEmpty: boolean; name: string; schoolId: string; status: "taken" }
  | { status: "invalid" | "notFound" | "signedOut" };

type NewSchool = {
  kind: "school" | "solo";
  name: string;
  officialNumber: string | null;
  officialSchoolId: string | null;
  place: string;
  settings: object;
  town: string | null;
};

type Taken = Extract<OpenSchoolAnswer, { status: "taken" }>;
type Opened = Extract<OpenSchoolAnswer, { status: "opened" }>;
type Found = NewSchool | Opened | Taken | { status: "notFound" };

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
  await tx.execute(
    sql`SELECT 1 FROM official_schools WHERE id = ${officialSchoolId}::uuid FOR UPDATE`,
  );

  const listed = await tx.query.officialSchools.findFirst({
    where: { id: officialSchoolId },
    with: {
      schools: {
        columns: { confirmedAt: true, id: true, name: true, parentId: true },
        // PostgreSQL puts the ones nobody confirmed last.
        orderBy: (row) => [asc(row.confirmedAt), asc(row.createdAt)],
        with: { logins: { columns: { userId: true } } },
      },
    },
  });

  if (!listed) {
    return { status: "notFound" };
  }

  const isTheirs = ({ logins }: (typeof listed.schools)[number]) =>
    logins.some((login) => login.userId === userId);

  const own = listed.schools.find((school) => isTheirs(school));

  // Another tab, or another day: it's the school they're in already.
  if (own && !apart) {
    return { schoolId: own.id, status: "opened" };
  }

  const others = listed.schools.filter((school) => !isTheirs(school));

  // Whoever answers for it, then the one its town holds for its principal, before whoever came first.
  const first =
    others.find(({ confirmedAt }) => confirmedAt) ??
    others.find(({ parentId }) => parentId) ??
    others[0];

  const isEmpty = first?.logins.length === 0;
  // A town may have added one that isn't its own, so nobody waits for its office to answer.
  const canOpenApart = !first?.confirmedAt && (!isEmpty || first.parentId !== null);

  if (first && !(apart && canOpenApart)) {
    return { canOpenApart, isEmpty, name: first.name, schoolId: first.id, status: "taken" };
  }

  return toListedSchool(listed);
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
    kind: input.from === "alone" ? "solo" : "school",
    name: input.name,
    officialNumber: null,
    officialSchoolId: null,
    place: input.place,
    settings: input.isUniversity
      ? { place: startUniversity(findPlace({ code: input.place })) }
      : {},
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

  await setUpNewSchool({ id, tx }, async (client) => {
    await client
      .insert(tables.schoolPeople)
      .values({
        ...name,
        id: personId,
        searchName: toSchoolSearch(name.givenName, name.familyName),
      });

    await client
      .insert(tables.schoolRoles)
      .values({ personId, reach: "school", role: kind === "solo" ? "teacherAlone" : "principal" });
  });

  await tx.insert(tables.schoolLogins).values({ personId, schoolId: id, userId: account.id });
}

/**
 * Opens a practice space for whoever is signed in, with everything in it for its first days. It proves nothing about who runs the school: until our
 * team confirms who answers for its records, the database keeps first names or numbers there and no more.
 */
export async function openSchool(sent: OpenSchoolInput): Promise<OpenSchoolAnswer> {
  const adult = await getSignedInAdult();

  if (!adult) {
    return { status: "signedOut" };
  }

  const parsed = inputSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const input = parsed.data;
  const { userId } = adult;
  const id = getHashedUuid(`school ${userId} ${input.key}`);

  const answer = await db.transaction(async (tx): Promise<OpenSchoolAnswer> => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))::text`);

    if (await tx.query.schools.findFirst({ columns: { id: true }, where: { id } })) {
      return { schoolId: id, status: "opened" };
    }

    const found = await findNew({ input, tx, userId });

    if ("status" in found) {
      return found;
    }

    await tx
      .insert(tables.organizations)
      .values({ id, kind: "school", name: found.name, slug: `school-${id}` });

    await tx.insert(tables.schools).values({ ...found, id, timeZone: input.timeZone });
    await writeFirstPerson({ account: adult.user, id, kind: found.kind, tx });
    await beginTrial(tx, { person: adult.user, schoolId: id });

    return { schoolId: id, status: "opened" };
  });

  if (answer.status === "opened") {
    revalidateCacheTags([
      getUserSessionCacheTag(userId),
      ...AREA_NAMES.map((area) => getSchoolTag({ area, schoolId: id })),
    ]);
  }

  return answer;
}
