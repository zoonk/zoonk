import "server-only";
import { randomUUID } from "node:crypto";
import { type Filter, type Guardian, asc, eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { readAlerts } from "../day/read-alerts";
import { getFullName, getInitials } from "../day/shown-name";
import { showAddress } from "../imports/read-contacts";
import { FAMILY_LANGUAGES } from "../messages/family-words/family-words";
import { pickLanguage } from "../messages/read-message";
import { toNameFields } from "../people/person-fields";
import { listPersonIds } from "../people/person-ids";
import { toJson } from "../work/to-json";
import { holdGuardians, readAskedAlert } from "./asked-alert";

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

/**
 * What a family knows of itself at this school: who may pick the child up, how we reach this adult, and what
 * everyone who's with the child reads about them.
 */
export const seeFamily = defineSchoolRead({
  area: "people",
  audiences: ["family"],
  input: aboutChild,
  isOnPhone: true,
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
    /** What everyone with the child knows, in the school's own words. */
    alerts: z.array(z.string()),
    asked: z.array(
      z.object({ id: z.string(), name: z.string(), relation: z.string(), what: z.string() }),
    ),
    /** What this adult said is wrong or missing there, until the office answers. */
    askedAlert: z.string().nullable(),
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
    const childIds = await listPersonIds(db, personId);

    const guardians = await db.query.guardians.findMany({
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { childId: { in: childIds } },
      with: { adult: true },
    });

    const alerts = await readAlerts({ db, personIds: [personId] });

    const me = foundRow(
      await db.query.schoolPeople.findFirst({
        where: { id: actor.personId },
        with: { contacts: { orderBy: { createdAt: "asc" } } },
      }),
    );

    const own = guardians.find(({ adultId }) => adultId === actor.personId);
    const askedAlert = own && readAskedAlert(own);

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
      alerts: alerts.get(personId) ?? [],
      asked: own
        ? readAsked(own).people.map(({ familyName, givenName, id, relation, what }) => ({
            id,
            name: [givenName, familyName].filter(Boolean).join(" "),
            relation,
            what,
          }))
        : [],
      askedAlert: askedAlert ? unseal(askedAlert.words) : null,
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
  isOnPhone: true,
  name: "askForAdult",
  output: z.object({}),
  run: async ({ actor, db }, { ask, personId }) => {
    const childIds = await listPersonIds(db, personId);
    await holdGuardians(db, childIds);

    const where = {
      adultId: actor.personId,
      childId: { in: childIds },
    } satisfies Filter<"guardians">;

    const own = foundRow(await db.query.guardians.findFirst({ where }));
    const asked = readAsked(own);

    const save = (people: typeof asked.people) =>
      db
        .update(tables.guardians)
        .set({ asked: toJson({ ...asked, people }) })
        .where(eq(tables.guardians.id, own.id));

    if ("forget" in ask) {
      await save(asked.people.filter(({ id }) => id !== ask.forget));
      return { after: { asked: "forgotten", name: null }, before: null, output: {} };
    }

    if (asked.people.length >= MOST_ASKED) {
      return refuse("tooMany");
    }

    const known =
      "adultId" in ask
        ? await db.query.guardians.findFirst({
            where: { adultId: ask.adultId, childId: where.childId },
            with: { adult: true },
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

const askedBySchema = z.object({
  /** The adult who asked. */
  by: z.string(),
  child: z.string(),
  childId: z.string(),
  id: z.string(),
});

const requestSchema = z.discriminatedUnion("what", [
  askedBySchema.extend({ name: z.string(), relation: z.string(), what: z.enum(["add", "remove"]) }),
  /**
   * Something wrong or missing in what everyone knows about the child. Its words are about health, so they're
   * only on the child's page (`seeHealth`).
   */
  askedBySchema.extend({ what: z.literal("alert") }),
]);

/** What families asked the office to change, the oldest first. What's about health is only for whoever may change it. */
export const seeFamilyRequests = defineSchoolRead({
  area: "contacts",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeFamilyRequests",
  output: z.array(requestSchema),
  run: async ({ db, may }) => {
    const keepsHealth = may("change", "health");

    const rows = await db.query.guardians.findMany({
      orderBy: { updatedAt: "asc" },
      where: { NOT: { asked: { isNull: true } } },
      with: { adult: true, child: true },
    });

    return rows.flatMap((row) => {
      const asked = {
        by: getFullName(row.adult),
        child: getFullName(row.child),
        childId: row.childId,
      };

      const alert = keepsHealth ? readAskedAlert(row) : null;

      return [
        ...(alert ? [{ ...asked, id: alert.id, what: "alert" as const }] : []),
        ...readAsked(row).people.map(({ familyName, givenName, id, relation, what }) => ({
          ...asked,
          id,
          name: [givenName, familyName].filter(Boolean).join(" "),
          relation,
          what,
        })),
      ];
    });
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

async function findRequest(db: SchoolsDb, { childIds, id }: { childIds: string[]; id: string }) {
  const rows = await db.query.guardians.findMany({ where: { childId: { in: childIds } } });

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
    await holdGuardians(db, childIds);

    const request = await findRequest(db, { childIds, id: requestId });

    if (!request) {
      return refuse("alreadyAnswered");
    }

    const { asked, found, row } = request;
    const rest = { ...asked, people: asked.people.filter(({ id }) => id !== requestId) };

    await db
      .update(tables.guardians)
      .set({ asked: toJson(rest) })
      .where(eq(tables.guardians.id, row.id));

    if (isYes && found.what === "add") {
      const { familyName, givenName, relation } = found;

      const adult = await db
        .insert(tables.schoolPeople)
        .values(toNameFields({ calledName: null, familyName, givenName }))
        .returning()
        .then(foundRow);

      await db
        .insert(tables.guardians)
        .values({ adultId: adult.id, childId: personId, mayPickUp: true, relation });
    }

    if (isYes && found.what === "remove" && found.adultId) {
      await db
        .delete(tables.guardians)
        .where(matching.guardians({ adultId: found.adultId, childId: { in: childIds } }));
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
  isOnPhone: true,
  name: "chooseLanguage",
  output: z.object({}),
  run: async ({ actor, db }, { language }) => {
    const me = foundRow(await db.query.schoolPeople.findFirst({ where: { id: actor.personId } }));

    await db
      .update(tables.schoolPeople)
      .set({ languages: [language, ...me.languages.filter((one) => one !== language)] })
      .where(eq(tables.schoolPeople.id, me.id));

    await db.update(tables.contacts).set({ language }).where(eq(tables.contacts.personId, me.id));

    return { after: { language }, before: { language: me.languages[0] ?? null }, output: {} };
  },
  target,
});
