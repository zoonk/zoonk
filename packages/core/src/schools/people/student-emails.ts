import { type StudentEmail, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { readEmails } from "../imports/read-contacts";
import { listWholePerson } from "./person-ids";

/** The university's and their own, and one more. */
const MOST_EMAILS = 3;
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
 * in as their child, or a child as their parent. The two can meet later, when records are joined or an adult is added,
 * so both ways in ask it again and stay closed until the school says whose it is.
 */
export async function listFamilyAddresses(
  db: SchoolsDb,
  { addresses, childIds }: { addresses: readonly string[]; childIds: readonly string[] },
): Promise<Set<string>> {
  const contacts = await db.query.contacts.findMany({
    columns: { address: true },
    where: {
      address: { in: [...addresses] },
      person: { children: { childId: { in: [...childIds] } } },
    },
  });

  return new Set(contacts.map(({ address }) => address));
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

/**
 * The emails a student gets in with, as the school typed them: none takes them all out. Whoever is in with one that's
 * gone is out at once.
 */
export const saveStudentEmails = defineSchoolChange({
  area: "contacts",
  input: z.strictObject({ emails: z.string().trim().max(MAX_TYPED), personId: uuidSchema() }),
  name: "saveStudentEmails",
  output: z.object({}),
  run: async ({ db, school }, { emails: typed, personId }) => {
    if (!school.keepsRecords) {
      return refuse("practiceSpace");
    }

    const ids = await listWholePerson(db, personId);
    const addresses = readEmails(typed).map(({ address }) => address);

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
