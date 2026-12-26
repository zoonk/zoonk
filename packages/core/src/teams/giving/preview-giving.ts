import "server-only";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TeamsEdition, type TeamsPerson, asc, db, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { findLanguagesOnTheirWay, findNotReadyYet } from "../languages/language-on-its-way";
import { findWhoHears, hearsSchema } from "../messages/who-hears";
import { byName } from "../people/_utils/by-name";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { type GivenThing, givenThingSchema, givenToSchema } from "./_utils/give-contract";
import { checkTargets, reachedWhere } from "./_utils/reach-people";

const FACES = 3;

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const languageSchema = z.object({
  language: z.string(),
  people: z.int(),
  /** `onItsWay`: being written, and whoever reads it gets the course once it's there. */
  state: z.enum(["missing", "onItsWay", "ready"]),
});

export const listTargets = defineTeamsRead({
  input: z.strictObject({}),
  name: "listTargets",
  needs: "leads",
  output: z.object({
    everyone: z.int().nullable(),
    groups: z.array(
      namedSchema.extend({ faces: z.array(namedSchema), people: z.int().nonnegative() }),
    ),
  }),
  reach: "people",
  run: async ({ actor, db: client }) => {
    const works = reachedWhere({ kind: "everyone" });
    const mayGiveToAll = holdsNeed(actor, "runs");

    const [groups, counts, everyone] = await Promise.all([
      client.query.teamsGroups.findMany({
        with: {
          people: {
            limit: FACES,
            // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
            orderBy: { leads: "desc", person: { name: "asc" }, personId: "asc" },
            where: { person: works },
            with: { person: { columns: { id: true, name: true } } },
          },
        },
      }),
      client.$groups(
        tables.teamsGroupPeople,
        { by: ["groupId"] },
        matching.teamsGroupPeople({ person: works }),
      ),
      mayGiveToAll ? client.$count(tables.teamsPeople, matching.teamsPeople(works)) : null,
    ]);

    const peopleIn = new Map(counts.map(({ count, groupId }) => [groupId, count]));

    return {
      everyone,
      groups: groups
        .toSorted(byName)
        .map(({ id, name, people }) => ({
          faces: people.map(({ person }) => person),
          id,
          name,
          people: peopleIn.get(id) ?? 0,
        })),
    };
  },
  tool: false,
});

async function countHaving(
  client: PeopleDb,
  { people, what }: { people: readonly Pick<TeamsPerson, "id">[]; what: GivenThing },
): Promise<number> {
  if (what.kind !== "training" && what.kind !== "situation") {
    return 0;
  }

  const works = await client.$groups(
    tables.teamsWorks,
    { by: ["personId"] },
    matching.teamsWorks({
      kind: what.kind,
      ...(what.kind === "training"
        ? { trainingId: what.trainingId }
        : { doneOn: { isNull: true }, situationId: what.situationId }),
    }),
  );

  const reached = new Set(people.map(({ id }) => id));
  return works.filter(({ personId }) => reached.has(personId)).length;
}

async function readChannels(client: PeopleDb, what: GivenThing) {
  if (what.kind === "situation") {
    const situation = await client.query.teamsSituations.findFirst({
      where: { id: what.situationId },
    });

    return situation?.channels ?? null;
  }

  if (what.kind === "training") {
    const training = await client.query.teamsTrainings.findFirst({
      where: { id: what.trainingId },
      with: { situation: { columns: { channels: true } } },
    });

    return training?.situation?.channels ?? null;
  }

  return null;
}

function pickChannel({ isByChat, isByPhone }: { isByChat: boolean; isByPhone: boolean }) {
  if (isByPhone) {
    return "phone" as const;
  }

  return isByChat ? ("chat" as const) : null;
}

async function countToWrite(
  { leads, organizationId, role }: TeamsActor,
  editions: readonly TeamsEdition[],
): Promise<number | null> {
  const [first] = editions;

  const course =
    first && holdsNeed({ leads, role }, "writes")
      ? await findTeachableCourse(db, { ...first, organizationId })
      : null;

  return course?.isOwn ? course.lessons.length : null;
}

export const previewGiving = defineTeamsRead({
  input: z.strictObject({ to: givenToSchema, what: givenThingSchema }),
  name: "previewGiving",
  needs: "leads",
  output: z.object({
    currency: z.string(),
    hears: hearsSchema,
    /** False while the first lessons of one of Zoonk's courses are written. People get it after. */
    isReady: z.boolean(),
    languages: z.array(languageSchema),
    lessonsToWrite: z.int().nullable(),
    people: z.int(),
    practice: z.enum(["chat", "phone"]).nullable(),
    whoHaveIt: z.int(),
  }),
  reach: "people",
  run: async ({ actor, db: client, now }, { to, what }) => {
    await checkTargets({ actor, db: client }, to);

    const [people, company, editions, channels] = await Promise.all([
      client.query.teamsPeople.findMany({
        columns: { id: true, language: true },
        where: reachedWhere(to),
      }),
      client.query.teamsCompanies
        .findFirst({
          columns: { callsOn: true, chatsOn: true, country: true, currency: true, languages: true },
        })
        .then(foundRow),
      what.kind === "training"
        ? client.query.teamsEditions.findMany({
            orderBy: (row) => [asc(row.createdAt), asc(row.id)],
            where: { trainingId: what.trainingId },
          })
        : [],
      readChannels(client, what),
    ]);

    if (what.kind === "training" && !(await isTheirs(client, what.trainingId))) {
      return notThere();
    }

    const main = company.languages[0] ?? "en";
    const readers = Map.groupBy(people, ({ language }) => language ?? main);

    const notReady = await findNotReadyYet(
      client,
      editions.map(({ trainingId }) => trainingId),
    );

    const isReady = notReady.size === 0;

    const ready = new Set(
      editions.filter(({ readyAt }) => readyAt || !isReady).map(({ language }) => language),
    );

    const beingWritten = await findLanguagesOnTheirWay(client, {
      now,
      trainingIds: editions.slice(0, 1).map(({ trainingId }) => trainingId),
    });

    const onItsWay = new Set(beingWritten.map(({ language }) => language));

    const languages =
      editions.length === 0
        ? []
        : [...readers]
            .map(([language, them]) => ({
              language,
              people: them.length,
              state:
                (ready.has(language) && ("ready" as const)) ||
                (onItsWay.has(language) && ("onItsWay" as const)) ||
                ("missing" as const),
            }))
            .toSorted((a, b) => b.people - a.people || a.language.localeCompare(b.language));

    const isByPhone = company.callsOn && channels?.includes("phone") === true;
    const isByChat = company.chatsOn && channels !== null;

    const [having, hears] = await Promise.all([
      countHaving(client, { people, what }),
      findWhoHears(client, {
        exceptId: actor.personId,
        kind: "given",
        now,
        personIds: people.map(({ id }) => id),
      }),
    ]);

    return {
      currency: company.currency ?? getBillCurrency(company.country),
      hears,
      isReady,
      languages,
      lessonsToWrite: languages.some(({ state }) => state === "missing")
        ? await countToWrite(actor, editions)
        : null,
      people: people.length - having,
      practice: pickChannel({ isByChat, isByPhone }),
      whoHaveIt: having,
    };
  },
  tool: false,
});

async function isTheirs(client: PeopleDb, trainingId: string): Promise<boolean> {
  return (await client.$count(tables.teamsTrainings, eq(tables.teamsTrainings.id, trainingId))) > 0;
}
