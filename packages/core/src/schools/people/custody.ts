import { type Filter, asc, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { NAME_PARTS } from "../day/shown-name";
import { holdPerson } from "./enroll";
import { keepContact } from "./keep-contact";
import { toShownName } from "./list-people";
import { toNameFields } from "./person-fields";
import { listPersonIds, listWholePerson } from "./person-ids";
import { listSharedEmails } from "./student-emails";

const MAX_NAME = 120;
const MAX_RELATION = 40;
const NAMES = { columns: { ...NAME_PARTS.columns, id: true } } as const;
const name = z.string().trim().min(1).max(MAX_NAME);
const relation = z.string().trim().min(1).max(MAX_RELATION);
const onChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

const rightsSchema = z.object({
  getsMessages: z.boolean(),
  mayPickUp: z.boolean(),
  maySee: z.boolean(),
});

type Rights = z.output<typeof rightsSchema>;

const custodySchema = rightsSchema.extend({ relation: z.string() });

/**
 * All of a child's records, held: nobody joins another to them, or changes what an adult may do, until this is done.
 * The one they're kept under comes first, whichever of them the page was opened on.
 */
async function holdChild(db: SchoolsDb, personId: string): Promise<[string, ...string[]]> {
  await holdPerson(db, personId);
  const [keptId = personId] = await listWholePerson(db, personId);
  await holdPerson(db, keptId);

  // Read once it's held: another record may have been joined while this waited.
  const [, ...joined] = await listPersonIds(db, keptId);
  return [keptId, ...joined];
}

/** An adult who was on two records of a child has a link for each, and what any of them allows holds. */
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
    const ids = await holdChild(db, personId);
    const links = await db.query.guardians.findMany({ where: { adultId, childId: { in: ids } } });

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

    // A second link, on another of the child's records, would allow what the first one doesn't.
    const ids = await holdChild(db, personId);
    const own = { adultId: known.id, childId: { in: ids } } satisfies Filter<"guardians">;

    if (await db.query.guardians.findFirst({ columns: { id: true }, where: own })) {
      return refuse("alreadyThere");
    }

    const count =
      (
        await db
          .insert(tables.guardians)
          .values({ ...custody, adultId: known.id, childId: ids[0] })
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
      childId: { in: await holdChild(db, personId) },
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
