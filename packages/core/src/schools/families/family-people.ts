import "server-only";
import { randomUUID } from "node:crypto";
import { DbNull, type Guardian } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getFullName, getInitials } from "../day/shown-name";
import { showAddress } from "../imports/read-contacts";
import { FAMILY_LANGUAGES } from "../messages/family-words/family-words";
import { pickLanguage } from "../messages/read-message";
import { toNameFields } from "../people/person-fields";
import { listPersonIds } from "../people/person-ids";
import { toJson } from "../work/to-json";

const MAX_NAME = 120;
const MAX_RELATION = 40;
/** More than any family asks for in one go, so nobody fills the office's list. */
const MOST_ASKED = 5;

const askedPersonSchema = z.object({
  adultId: z.string().nullable(),
  familyName: z.string().nullable(),
  givenName: z.string(),
  id: z.string(),
  mayPickUp: z.boolean(),
  relation: z.string(),
  what: z.enum(["add", "remove"]),
});

const askedSchema = z.looseObject({ people: z.array(askedPersonSchema).default([]) });

/** `Guardian.asked`, which other parts of a family's page keep their own requests in too. */
function readAsked({ asked }: Pick<Guardian, "asked">) {
  return askedSchema.parse(asked ?? {});
}

const aboutChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

/** What a family knows of itself at this school: who may pick the child up, and how we reach this adult. */
export const seeFamily = defineSchoolRead({
  area: "people",
  audiences: ["family"],
  input: aboutChild,
  name: "seeFamily",
  output: z.object({
    adults: z.array(
      z.object({
        id: z.string(),
        initials: z.string(),
        isMe: z.boolean(),
        mayPickUp: z.boolean(),
        name: z.string(),
        relation: z.string(),
      }),
    ),
    asked: z.array(
      z.object({ id: z.string(), name: z.string(), relation: z.string(), what: z.string() }),
    ),
    contacts: z.array(
      z.object({
        channel: z.enum(["call", "email", "text", "whatsapp"]),
        id: z.string(),
        /** What we sent there came back, or they asked us to stop. */
        isOff: z.boolean(),
        shown: z.string(),
      }),
    ),
    language: z.string(),
    schoolId: z.string(),
  }),
  run: async ({ actor, db, school }, { personId }) => {
    const guardians = await db.guardian.findMany({
      include: { adult: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      where: { childId: { in: await listPersonIds(db, personId) } },
    });

    const me = await db.schoolPerson.findUniqueOrThrow({
      include: { contacts: { orderBy: { createdAt: "asc" } } },
      where: { id: actor.personId },
    });

    const own = guardians.find(({ adultId }) => adultId === actor.personId);

    return {
      adults: guardians
        .filter(({ adultId, mayPickUp }) => mayPickUp || adultId === actor.personId)
        .map(({ adult, mayPickUp, relation }) => ({
          id: adult.id,
          initials: getInitials(adult),
          isMe: adult.id === actor.personId,
          mayPickUp,
          name: getFullName(adult),
          relation,
        })),
      asked: own
        ? readAsked(own).people.map(({ familyName, givenName, id, relation, what }) => ({
            id,
            name: [givenName, familyName].filter(Boolean).join(" "),
            relation,
            what,
          }))
        : [],
      contacts: me.contacts.map(({ address, channel, id, returnedAt, stoppedAt }) => ({
        channel,
        id,
        isOff: returnedAt !== null || stoppedAt !== null,
        shown: showAddress({ address, place: school.place }),
      })),
      language: pickLanguage({ contacts: me.contacts, person: me, school }),
      schoolId: school.id,
    };
  },
  target,
});

/** An adult to add or take off a child. It changes nothing until the office, which checks custody, says yes. */
export const askForAdult = defineSchoolChange({
  alsoChanges: ["contacts"],
  area: "people",
  audiences: ["family"],
  input: aboutChild.extend({
    ask: z.union([
      z.strictObject({
        familyName: z.string().trim().max(MAX_NAME).nullable().default(null),
        givenName: z.string().trim().min(1).max(MAX_NAME),
        relation: z.string().trim().min(1).max(MAX_RELATION),
      }),
      z.strictObject({ adultId: uuidSchema() }),
      /** They changed their mind about one of theirs. */
      z.strictObject({ forget: uuidSchema() }),
    ]),
  }),
  name: "askForAdult",
  output: z.object({}),
  run: async ({ actor, db }, { ask, personId }) => {
    const where = { adultId: actor.personId, childId: { in: await listPersonIds(db, personId) } };
    const own = await db.guardian.findFirstOrThrow({ where });
    const asked = readAsked(own);

    const save = (people: typeof asked.people) =>
      db.guardian.update({ data: { asked: toJson({ ...asked, people }) }, where: { id: own.id } });

    if ("forget" in ask) {
      await save(asked.people.filter(({ id }) => id !== ask.forget));
      return { after: { asked: "forgotten", name: null }, before: null, output: {} };
    }

    if (asked.people.length >= MOST_ASKED) {
      return refuse("tooMany");
    }

    const known =
      "adultId" in ask
        ? await db.guardian.findFirst({
            include: { adult: true },
            where: { adultId: ask.adultId, childId: where.childId },
          })
        : null;

    if ("adultId" in ask && !known) {
      return refuse("notFound");
    }

    const wanted: z.output<typeof askedPersonSchema> = {
      adultId: known?.adultId ?? null,
      familyName: known?.adult.familyName ?? ("familyName" in ask ? ask.familyName || null : null),
      givenName: known?.adult.givenName ?? ("givenName" in ask ? ask.givenName : ""),
      id: randomUUID(),
      mayPickUp: true,
      relation: known?.relation ?? ("relation" in ask ? ask.relation : ""),
      what: known ? "remove" : "add",
    };

    await save([...asked.people, wanted]);

    return {
      after: { asked: wanted.what, name: `${wanted.givenName} ${wanted.familyName ?? ""}`.trim() },
      before: null,
      output: {},
    };
  },
  target,
});

const requestSchema = z.object({
  /** The adult who asked. */
  by: z.string(),
  child: z.string(),
  childId: z.string(),
  id: z.string(),
  name: z.string(),
  relation: z.string(),
  what: z.enum(["add", "remove"]),
});

/** What families asked the office to change, the oldest first. */
export const seeFamilyRequests = defineSchoolRead({
  area: "contacts",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeFamilyRequests",
  output: z.array(requestSchema),
  run: async ({ db }) => {
    const rows = await db.guardian.findMany({
      include: { adult: true, child: true },
      orderBy: { updatedAt: "asc" },
      where: { NOT: { asked: { equals: DbNull } } },
    });

    return rows.flatMap((row) =>
      readAsked(row).people.map(({ familyName, givenName, id, relation, what }) => ({
        by: getFullName(row.adult),
        child: getFullName(row.child),
        childId: row.childId,
        id,
        name: [givenName, familyName].filter(Boolean).join(" "),
        relation,
        what,
      })),
    );
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

async function findRequest(db: SchoolsDb, { childIds, id }: { childIds: string[]; id: string }) {
  const rows = await db.guardian.findMany({ where: { childId: { in: childIds } } });

  return (
    rows.flatMap((row) => {
      const asked = readAsked(row);
      const found = asked.people.find((one) => one.id === id);
      return found ? [{ asked, found, row }] : [];
    })[0] ?? null
  );
}

/**
 * The office's word on it. A yes writes the adult with what may be picked up and nothing else: seeing the
 * child's records and getting messages is a custody question the office answers on its own page.
 */
export const answerFamilyRequest = defineSchoolChange({
  alsoChanges: ["contacts", "messages", "people"],
  area: "custody",
  input: aboutChild.extend({ isYes: z.boolean(), requestId: uuidSchema() }),
  name: "answerFamilyRequest",
  output: z.object({}),
  run: async ({ db }, { isYes, personId, requestId }) => {
    const childIds = await listPersonIds(db, personId);

    // Two people in the office may press yes at once, and one adult is written.
    await db.$queryRaw`
      SELECT id FROM guardians WHERE child_id = ANY (${childIds}::uuid[]) ORDER BY id FOR UPDATE`;

    const request = await findRequest(db, { childIds, id: requestId });

    if (!request) {
      return refuse("alreadyAnswered");
    }

    const { asked, found, row } = request;
    const rest = { ...asked, people: asked.people.filter(({ id }) => id !== requestId) };

    await db.guardian.update({ data: { asked: toJson(rest) }, where: { id: row.id } });

    if (isYes && found.what === "add") {
      const { familyName, givenName } = found;

      const adult = await db.schoolPerson.create({
        data: toNameFields({ calledName: null, familyName, givenName }),
      });

      await db.guardian.create({
        data: { adultId: adult.id, childId: personId, mayPickUp: true, relation: found.relation },
      });
    }

    if (isYes && found.what === "remove" && found.adultId) {
      await db.guardian.deleteMany({
        where: { adultId: found.adultId, childId: { in: childIds } },
      });
    }

    return {
      after: { answer: isYes ? "yes" : "no", name: found.givenName, what: found.what },
      before: null,
      output: {},
    };
  },
  target,
});

/** The language this adult gets everything in, which may be one the app itself doesn't speak. */
export const chooseLanguage = defineSchoolChange({
  alsoChanges: ["messages"],
  area: "people",
  audiences: ["family"],
  input: aboutChild.extend({ language: z.enum(FAMILY_LANGUAGES) }),
  name: "chooseLanguage",
  output: z.object({}),
  run: async ({ actor, db }, { language }) => {
    const me = await db.schoolPerson.findUniqueOrThrow({ where: { id: actor.personId } });

    await db.schoolPerson.update({
      data: { languages: [language, ...me.languages.filter((one) => one !== language)] },
      where: { id: actor.personId },
    });

    await db.contact.updateMany({ data: { language }, where: { personId: actor.personId } });

    return { after: { language }, before: { language: me.languages[0] ?? null }, output: {} };
  },
  target,
});
