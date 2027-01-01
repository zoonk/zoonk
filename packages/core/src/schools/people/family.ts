import { type Filter, asc, eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { NAME_PARTS } from "../day/shown-name";
import { liveRole } from "../roles/role-rules";
import { readHomeAddress } from "./home-address";
import { keepContact } from "./keep-contact";
import { toShownName } from "./list-people";
import { toNameFields } from "./person-fields";
import { listPersonIds } from "./person-ids";
import { CONTACTS, contactSchema, toContacts } from "./shown-contacts";
import { isChildsEmail, listSharedEmails, mayHaveEmail, readStudentEmails } from "./student-emails";

const MAX_NAME = 120;
const MAX_RELATION = 40;
const NAMES = { columns: { ...NAME_PARTS.columns, id: true } } as const;
const name = z.string().trim().min(1).max(MAX_NAME);
const relation = z.string().trim().min(1).max(MAX_RELATION);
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

const rightsSchema = z.object({
  getsMessages: z.boolean(),
  mayPickUp: z.boolean(),
  maySee: z.boolean(),
});

type Rights = z.output<typeof rightsSchema>;

const custodySchema = rightsSchema.extend({ relation: z.string() });

/** An adult has a link for each record of a child that was joined, and what any of them allows holds. */
function joinRights(links: readonly Rights[]): Rights {
  return {
    getsMessages: links.some(({ getsMessages }) => getsMessages),
    mayPickUp: links.some(({ mayPickUp }) => mayPickUp),
    maySee: links.some(({ maySee }) => maySee),
  };
}

/** What each adult may do for this child. Few may open it, and each opening is in the history. */
export const seeCustody = defineSchoolRead({
  area: "custody",
  input: onChild,
  name: "seeCustody",
  output: z.array(custodySchema.extend({ id: z.string(), name: z.string() })),
  run: async ({ db }, { personId }) => {
    const guardians = await db.query.guardians.findMany({
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { childId: { in: await listPersonIds(db, personId) } },
      with: { adult: NAMES },
    });

    return [...Map.groupBy(guardians, ({ adultId }) => adultId).values()].flatMap((links) =>
      links
        .slice(0, 1)
        .map(({ adult, relation: said }) => ({
          ...joinRights(links),
          id: adult.id,
          name: toShownName(adult),
          relation: said,
        })),
    );
  },
  target,
});

/**
 * Changes what one adult may do for one child. It holds from this moment: every page they open and every
 * message on its way reads it again. Only what somebody pressed is asked for, and it goes on what's there now: a page
 * opened before a judge's order can't give back what the order took away.
 */
export const changeCustody = defineSchoolChange({
  alsoChanges: ["contacts", "messages", "people"],
  area: "custody",
  input: onChild.extend({
    adultId: uuidSchema(),
    change: rightsSchema.partial().refine((change) => Object.keys(change).length > 0),
  }),
  name: "changeCustody",
  output: rightsSchema,
  run: async ({ db }, { adultId, change, personId }) => {
    const ids = await listPersonIds(db, personId);

    const links = await db
      .select()
      .from(tables.guardians)
      .where(matching.guardians({ adultId, childId: { in: ids } }))
      .orderBy(asc(tables.guardians.createdAt), asc(tables.guardians.id))
      .for("update");

    if (links.length === 0) {
      return refuse("notFound");
    }

    const toChange = { id: { in: links.map(({ id }) => id) } };
    await db.update(tables.guardians).set(change).where(matching.guardians(toChange));

    // Nobody hears about a child they can't see.
    await db
      .update(tables.guardians)
      .set({ getsMessages: false })
      .where(matching.guardians({ ...toChange, maySee: false }));

    const before = joinRights(links);
    const after = joinRights(await db.query.guardians.findMany({ where: toChange }));

    return { after: { adultId, ...after }, before: { adultId, ...before }, output: after };
  },
  target,
});

const MAX_ADDRESS = 200;

/** Somebody the school doesn't have yet, with how to reach them for whoever keeps that too. */
const newAdultSchema = z.strictObject({
  contact: z
    .strictObject({
      address: z.string().trim().min(1).max(MAX_ADDRESS),
      language: z.string().min(2).max(10).nullable().default(null),
    })
    .nullable()
    .default(null),
  familyName: name.nullable().default(null),
  givenName: name,
});

/** Another adult for a child: someone the school has, such as a brother's mother, or someone new. */
export const addGuardian = defineSchoolChange({
  alsoChanges: ["contacts", "messages", "people"],
  area: "custody",
  input: onChild.extend({
    ...custodySchema.shape,
    adult: z.union([z.strictObject({ id: uuidSchema() }), newAdultSchema]),
    relation,
  }),
  name: "addGuardian",
  output: z.object({ adultId: z.string() }),
  run: async ({ db, may, reach, school }, { adult, personId, ...custody }) => {
    // Somebody the school has gets a phone or an email on their own page, by whoever may change it there.
    const newContact = "id" in adult ? null : adult.contact;

    if (newContact && !may("change", "contacts")) {
      return refuse("notYours");
    }

    const known =
      "id" in adult
        ? await reach.schoolPeople.findFirst({ where: { id: adult.id } })
        : foundRow(
            await db
              .insert(tables.schoolPeople)
              .values(
                toNameFields({
                  calledName: null,
                  familyName: adult.familyName,
                  givenName: adult.givenName,
                }),
              )
              .returning(),
          );

    if (!known || known.id === personId) {
      return refuse("notFound");
    }

    const count =
      (
        await db
          .insert(tables.guardians)
          .values({ ...custody, adultId: known.id, childId: personId })
          .onConflictDoNothing()
      ).rowCount ?? 0;

    const kept =
      newContact &&
      (await keepContact({ ...newContact, db, personId: known.id, place: school.place }));

    const contact = kept && {
      address: kept.address,
      channel: kept.channel,
      language: kept.language,
    };

    // This adult's email is what the child logs in with. Only somebody who knows them says whose it is.
    if ((await listSharedEmails(db, personId)).length > 0) {
      return refuse("sharedEmail");
    }

    return count === 1
      ? {
          after: { ...custody, adultId: known.id, ...(contact && { contact }) },
          before: null,
          output: { adultId: known.id },
        }
      : refuse("alreadyThere");
  },
  target,
});

/** Takes an adult off a child. The adult stays, with their other children. */
export const removeGuardian = defineSchoolChange({
  alsoChanges: ["contacts", "messages", "people"],
  area: "custody",
  input: onChild.extend({ adultId: uuidSchema() }),
  name: "removeGuardian",
  output: z.object({}),
  run: async ({ db }, { adultId, personId }) => {
    const where = {
      adultId,
      childId: { in: await listPersonIds(db, personId) },
    } satisfies Filter<"guardians">;

    const before = await db.query.guardians.findFirst({ where });

    if (!before) {
      return refuse("notFound");
    }

    await db.delete(tables.guardians).where(matching.guardians(where));
    const { getsMessages, mayPickUp, maySee, relation: said } = before;

    return {
      after: { adultId: null },
      before: { adultId, getsMessages, mayPickUp, maySee, relation: said },
      output: {},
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
