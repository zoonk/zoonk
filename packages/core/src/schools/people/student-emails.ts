import { type StudentEmail, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { isLetInAlone, mayBeInOn } from "../access/lets-in";
import { type SchoolFacts } from "../access/school-facts";
import { readEmails } from "../imports/read-contacts";
import { listWholePerson } from "./person-ids";

/** The university's and their own, and one more. */
export const MOST_EMAILS = 3;
const MAX_TYPED = 600;

/** A student's own emails, on their record or on another that turned out to be theirs. */
export function readStudentEmails(
  db: SchoolsDb,
  ids: readonly string[],
): Promise<Pick<StudentEmail, "address" | "id" | "personId">[]> {
  return db.query.studentEmails.findMany({
    columns: { address: true, id: true, personId: true },
    orderBy: { createdAt: "asc" },
    where: { personId: { in: [...ids] } },
  });
}

/**
 * Of these addresses, the ones an adult of this student uses. One address never opens both: with it a parent would be
 * in as their child, or a child as their parent. Whatever writes an email, a contact, a guardian or a joined record
 * keeps it so: it's refused where somebody can choose, and where nobody can, the student's goes.
 */
async function listFamilyAddresses(
  db: SchoolsDb,
  { addresses, childIds }: { addresses: readonly string[]; childIds: readonly string[] },
): Promise<Set<string>> {
  const contacts = await db.query.contacts.findMany({
    columns: { address: true },
    where: {
      address: { in: [...addresses] },
      person: { children: { childId: { in: [...childIds] } } },
      stoppedAt: { isNull: true },
    },
  });

  return new Set(contacts.map(({ address }) => address));
}

/** What this student logs in with that's an adult's of theirs too, on any of their records. */
export async function listSharedEmails(
  db: SchoolsDb,
  personId: string,
): Promise<Pick<StudentEmail, "address" | "id">[]> {
  const childIds = await listWholePerson(db, personId);
  const emails = await readStudentEmails(db, childIds);
  const addresses = emails.map(({ address }) => address);
  const familys = await listFamilyAddresses(db, { addresses, childIds });
  return emails.filter(({ address }) => familys.has(address));
}

/** Where nobody is there to choose, such as when an adult's two records are joined by their invitation. */
export async function dropSharedEmails(db: SchoolsDb, personId: string): Promise<void> {
  const shared = await listSharedEmails(db, personId);

  await db
    .delete(tables.studentEmails)
    .where(matching.studentEmails({ id: { in: shared.map(({ id }) => id) } }));
}

/** Whether an adult's address is one of their children's own, on any of the records that child turned out to have. */
export async function isChildsEmail(
  db: SchoolsDb,
  { address, adultId }: { address: string; adultId: string },
): Promise<boolean> {
  const count = await db.$count(
    tables.studentEmails,
    matching.studentEmails({
      address,
      person: {
        OR: [
          { adults: { adultId } },
          { merged: { adults: { adultId } } },
          { mergedInto: { OR: [{ adults: { adultId } }, { merged: { adults: { adultId } } }] } },
        ],
      },
    }),
  );

  return count > 0;
}

type Asked = { db: SchoolsDb; now: Date; personIds: readonly string[]; school: SchoolFacts };

/** Whose email may be kept: a teacher alone keeps none of a student who may not log in. */
export async function listMayHaveEmail({
  db,
  now,
  personIds,
  school,
}: Asked): Promise<ReadonlySet<string>> {
  if (!isLetInAlone(school)) {
    return new Set(school.keepsRecords ? personIds : []);
  }

  const mayBeIn = await db.query.enrollments.findMany({
    columns: { personId: true },
    where: { AND: [mayBeInOn({ now, schools: [school] })], personId: { in: [...personIds] } },
  });

  return new Set(mayBeIn.map(({ personId }) => personId));
}

/** The same of one student, by every record that turned out to be theirs. */
export async function mayHaveEmail(asked: Asked): Promise<boolean> {
  const may = await listMayHaveEmail(asked);
  return may.size > 0;
}

/**
 * Of these addresses, the ones of whoever answers with a teacher alone: a colleague is never one of the students under
 * that name. At a school somebody may work and study.
 */
export async function listStaffAddresses({
  addresses,
  db,
  school,
}: {
  addresses: readonly string[];
  db: SchoolsDb;
  school: SchoolFacts;
}): Promise<ReadonlySet<string>> {
  if (!isLetInAlone(school)) {
    return new Set();
  }

  const contacts = await db.query.contacts.findMany({
    columns: { address: true },
    where: { address: { in: [...addresses] }, person: { roles: true } },
  });

  return new Set(contacts.map(({ address }) => address));
}

/**
 * The emails a student gets in with, as the school typed them: none takes them all out. Whoever is in with one that's
 * gone is out at once.
 */
export const saveStudentEmails = defineSchoolChange({
  area: "contacts",
  input: z.strictObject({ emails: z.string().trim().max(MAX_TYPED), personId: uuidSchema() }),
  name: "saveStudentEmails",
  output: z.object({}),
  run: async ({ db, now, school }, { emails: typed, personId }) => {
    if (!school.keepsRecords && !school.admitsStudents) {
      return refuse("practiceSpace");
    }

    const ids = await listWholePerson(db, personId);

    // One that's there can always be taken out.
    if (typed && !(await mayHaveEmail({ db, now, personIds: ids, school }))) {
      return refuse("tooYoung");
    }

    const addresses = readEmails(typed).map(({ address }) => address);

    if ((await listStaffAddresses({ addresses, db, school })).size > 0) {
      return refuse("familyEmail");
    }

    // Half of what was typed is never saved as if it were all of it.
    const isRead = typed.split(/[\s,;]+/u).filter(Boolean).length === addresses.length;

    if (!isRead || addresses.length > MOST_EMAILS) {
      return refuse("unreadableEmail");
    }

    const isStudent =
      (await db.$count(tables.enrollments, matching.enrollments({ personId: { in: ids } }))) > 0;

    if (!isStudent) {
      return refuse("notFound");
    }

    if ((await listFamilyAddresses(db, { addresses, childIds: ids })).size > 0) {
      return refuse("familyEmail");
    }

    const before = await readStudentEmails(db, ids);
    const known = new Set(before.map(({ address }) => address));
    const added = addresses.filter((address) => !known.has(address));

    await db
      .delete(tables.studentEmails)
      .where(matching.studentEmails({ address: { notIn: addresses }, personId: { in: [...ids] } }));

    if (added.length > 0) {
      await db
        .insert(tables.studentEmails)
        .values(added.map((address) => ({ address, personId })))
        .onConflictDoNothing();
    }

    const after = await readStudentEmails(db, ids);

    // Another student has it. Theirs goes first, by whoever knows whose it is.
    if (after.length !== addresses.length) {
      return refuse("emailTaken");
    }

    return {
      after: { emails: addresses.join(", ") },
      before: { emails: before.map(({ address }) => address).join(", ") },
      output: {},
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
