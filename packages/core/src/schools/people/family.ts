import { asc, eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { NAME_PARTS } from "../day/shown-name";
import { liveRole } from "../roles/role-rules";
import { readHomeAddress } from "./home-address";
import { keepContact } from "./keep-contact";
import { toShownName } from "./list-people";
import { listPersonIds } from "./person-ids";
import { CONTACTS, contactSchema, toContacts } from "./shown-contacts";
import { isChildsEmail, mayHaveEmail, readStudentEmails } from "./student-emails";

const MAX_ADDRESS = 200;
const NAMES = { columns: { ...NAME_PARTS.columns, id: true } } as const;
const onChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

/** How to reach someone: a student's adults, or an adult's own phones. What each may do is `seeCustody`. */
export const seeContacts = defineSchoolRead({
  area: "contacts",
  input: onChild,
  name: "seeContacts",
  output: z.object({
    adults: z.array(
      z.object({
        contacts: z.array(contactSchema),
        id: z.string(),
        name: z.string(),
        relation: z.string(),
      }),
    ),
    /** Where a student lives. */
    homeAddress: z.string().nullable(),
    own: z.array(contactSchema),
    /** What a student logs in with. Never where their family is written to. */
    studentEmails: z.array(z.string()),
    /** They may log in with an email of their own: not in a practice space, nor too young for a teacher alone. */
    takesEmail: z.boolean(),
  }),
  run: async ({ db, now, school }, { personId }) => {
    const ids = await listPersonIds(db, personId);

    const guardians = await db.query.guardians.findMany({
      columns: { relation: true },
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { childId: { in: ids } },
      with: {
        adult: { columns: { ...NAMES.columns, languages: true }, with: { contacts: CONTACTS } },
      },
    });

    const own = await db.query.contacts.findMany({ ...CONTACTS, where: { personId: { in: ids } } });

    const person = foundRow(
      await db.query.schoolPeople.findFirst({
        columns: { languages: true },
        where: { id: personId },
      }),
    );

    const adults = [...new Map(guardians.map((one) => [one.adult.id, one])).values()];

    return {
      adults: adults.map(({ adult, relation: said }) => ({
        contacts: toContacts({ contacts: adult.contacts, person: adult, school }),
        id: adult.id,
        name: toShownName(adult),
        relation: said,
      })),
      homeAddress: await readHomeAddress(db, personId),
      own: toContacts({ contacts: own, person, school }),
      studentEmails: (await readStudentEmails(db, ids)).map(({ address }) => address),
      takesEmail: await mayHaveEmail({ db, now, personIds: ids, school }),
    };
  },
  target,
});

/** A phone or an address, read as the school's country writes them. */
export const addContact = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "contacts",
  input: onChild.extend({
    address: z.string().trim().min(1).max(MAX_ADDRESS),
    language: z.string().min(2).max(10).nullable().default(null),
  }),
  name: "addContact",
  output: z.object({ contactId: z.string() }),
  run: async ({ db, now, school }, { address, language, personId }) => {
    const isStaff = await db.$count(
      tables.schoolRoles,
      matching.schoolRoles({ ...liveRole(now), personId }),
    );

    if (!school.keepsRecords && isStaff === 0) {
      return refuse("practiceSpace");
    }

    const contact = await keepContact({ address, db, language, personId, place: school.place });

    return {
      after: { address: contact.address, channel: contact.channel, language },
      before: null,
      output: { contactId: contact.id },
    };
  },
  target,
});

/**
 * Nothing more goes there, and whatever device proved it was them with it is out. The row stays, so an import
 * doesn't bring it back as new.
 */
export const stopContact = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "contacts",
  input: onChild.extend({ contactId: uuidSchema(), isStopped: z.boolean().default(true) }),
  name: "stopContact",
  output: z.object({}),
  run: async ({ db, now }, { contactId, isStopped, personId }) => {
    const contact = await db.query.contacts.findFirst({ where: { id: contactId, personId } });

    if (!contact) {
      return refuse("notFound");
    }

    const { address } = contact;

    if (!isStopped && (await isChildsEmail(db, { address, adultId: personId }))) {
      return refuse("studentEmail");
    }

    foundRow(
      await db
        .update(tables.contacts)
        .set({ stoppedAt: isStopped ? now : null })
        .where(eq(tables.contacts.id, contactId))
        .returning({ id: tables.contacts.id }),
    );

    if (isStopped) {
      await db.delete(tables.schoolSessions).where(eq(tables.schoolSessions.contactId, contactId));
    }

    return {
      after: { address, isStopped },
      before: { address, isStopped: contact.stoppedAt !== null },
      output: {},
    };
  },
  target,
});
