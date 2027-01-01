import "server-only";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TeamsEdition, type TeamsPerson, asc, db, foundRow, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { findLanguagesOnTheirWay, findNotReadyYet } from "../languages/language-on-its-way";
import { findWordsGap, readOwnWords, wordsGapSchema } from "../languages/words-gap";
import { findWhoHears, hearsSchema } from "../messages/who-hears";
import { getWorkingMoment, pickWorkingHours } from "../messages/working-hours";
import { BY_NAME } from "../people/_utils/after-person";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { readSaidGroups, saidGroupsSchema } from "../required/_utils/said-groups";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { findTaughtInPerson } from "../work/find-taught-in-person";
import { findWhatWaits } from "../work/give-missing";
import { isLawWhole } from "../writing/law-courses";
import {
  type GivenThing,
  type GivenTo,
  givenThingSchema,
  givenToSchema,
} from "./_utils/give-contract";
import { pickChannel, readChannels } from "./_utils/given-channels";
import { findGivenLaw } from "./_utils/law-giving";
import { arrivingWhere, checkTargets, reachedWhere, targetedWhere } from "./_utils/reach-people";

const FACES = 3;

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const languageSchema = z.object({
  language: z.string(),
  /** Who reads it, by name. */
  names: z.array(z.string()),
  people: z.int(),
  /** `onItsWay`: being written, and whoever reads it gets the course once it's there. */
  state: z.enum(["missing", "onItsWay", "ready"]),
});

const MAX_PICKED = 50;

export const listTargets = defineTeamsRead({
  /** `personIds`: whom somebody picked before the sheet opens. */
  input: z.strictObject({ personIds: z.array(uuidSchema()).max(MAX_PICKED).default([]) }),
  name: "listTargets",
  needs: "leads",
  output: z.object({
    everyone: z.int().nullable(),
    groups: z.array(
      namedSchema.extend({ faces: z.array(shownPersonSchema), people: z.int().nonnegative() }),
    ),
    picked: z.array(shownPersonSchema),
    /** The day an email about something given now leaves, by the company's own hours. */
    toldOn: z.date(),
  }),
  reach: "people",
  run: async ({ actor, db: client, now }, { personIds }) => {
    // As many as the company has, so nobody it just added seems lost.
    const works = targetedWhere({ kind: "everyone" });
    const mayGiveToAll = holdsNeed(actor, "runs");

    const [groups, counts, everyone, company, picked] = await Promise.all([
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
      client.query.teamsCompanies
        .findFirst({ columns: { timeZone: true, workingHours: true } })
        .then(foundRow),
      personIds.length > 0
        ? client.query.teamsPeople.findMany({
            columns: { id: true, name: true },
            orderBy: BY_NAME,
            where: targetedWhere({ groupIds: [], kind: "some", personIds }),
          })
        : [],
    ]);

    const { timeZone, workingHours } = company;
    const hours = pickWorkingHours([workingHours]);
    const leavesAt = getWorkingMoment({ after: now, hours, timeZone });

    const lookOf = await client.findLooks([
      ...groups.flatMap(({ people }) => people.map(({ person }) => person.id)),
      ...picked.map(({ id }) => id),
    ]);

    const peopleIn = new Map(counts.map(({ count, groupId }) => [groupId, count]));

    return {
      everyone,
      groups: groups
        .toSorted(byName)
        .map(({ id, name, people }) => ({
          faces: people.map(({ person }) => ({ ...person, look: lookOf(person.id) })),
          id,
          name,
          people: peopleIn.get(id) ?? 0,
        })),
      picked: picked.map((person) => ({ ...person, look: lookOf(person.id) })),
      toldOn: getDateInTimeZone({ date: leavesAt, timeZone }),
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

/** Whoever somebody picked by name who starts on a day ahead. They get it that day. */
async function findStarting(
  client: PeopleDb,
  {
    now,
    organizationId,
    to,
    what,
  }: { now: Date; organizationId: string; to: GivenTo; what: GivenThing },
) {
  const { today } = await readToday(client, now);

  const people =
    to.kind === "some" && to.personIds.length > 0
      ? await client.query.teamsPeople.findMany({
          columns: { firstDay: true, id: true, name: true },
          orderBy: BY_NAME,
          where: {
            approvedAt: { isNotNull: true },
            firstDay: { gt: today },
            id: { in: [...to.personIds] },
            leftOn: { isNull: true },
          },
        })
      : [];

  const waits = await findWhatWaits(db, {
    now,
    organizationId,
    personIds: people.map(({ id }) => id),
  });

  const having = new Set(
    waits
      .filter(
        ({ kind, situationId, trainingId }) =>
          kind === what.kind &&
          ((what.kind === "training" && what.trainingId === trainingId) ||
            (what.kind === "situation" && what.situationId === situationId)),
      )
      .map(({ personId }) => personId),
  );

  return people.flatMap(({ firstDay, id, name }) =>
    firstDay ? [{ firstDay, hasIt: having.has(id), id, name }] : [],
  );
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
    /** Whoever else it's for and isn't in yet, which is when they get it: a first day or the plan is ahead. */
    arriving: z.int().nonnegative(),
    currency: z.string(),
    hears: hearsSchema,
    /** False before a law's course is all there, or the first lessons of one of Zoonk's. People get it after. */
    isReady: z.boolean(),
    languages: z.array(languageSchema),
    lessonsToWrite: z.int().nullable(),
    /** The language whoever reads another one gets it in. Null for what has none, such as a task. */
    mainLanguage: z.string().nullable(),
    /** What the company says its people read and it isn't in, when nobody we know of who gets it reads that. */
    otherLanguages: z.array(z.string()),
    people: z.int(),
    practice: z.enum(["chat", "phone"]).nullable(),
    /** Of the people it goes to, whom the company already said a law's question of. */
    saidGroups: saidGroupsSchema,
    /** Whoever was picked by name and starts on a day ahead, which is when they get it. */
    starting: z.array(namedSchema.extend({ firstDay: z.date(), hasIt: z.boolean() })),
    whoHaveIt: z.int(),
    /** Whoever reads a language that what the company wrote about the course isn't in. */
    words: wordsGapSchema.nullable(),
  }),
  reach: "people",
  run: async ({ actor, db: client, now }, { to, what }) => {
    await checkTargets({ actor, db: client }, to);

    const [people, coming, company, editions, ownWords, channels] = await Promise.all([
      client.query.teamsPeople.findMany({
        columns: { id: true, language: true, name: true },
        orderBy: BY_NAME,
        where: reachedWhere(to),
      }),
      client.query.teamsPeople.findMany({ columns: { id: true }, where: arrivingWhere(to) }),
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
      what.kind === "training" ? readOwnWords(client, what.trainingId) : null,
      readChannels(client, what),
    ]);

    if (what.kind === "training" && !ownWords) {
      return notThere();
    }

    const main = company.languages[0] ?? "en";
    const readers = Map.groupBy(people, ({ language }) => language ?? main);

    const trainingIds = editions.map(({ trainingId }) => trainingId);

    const isReady =
      (await findNotReadyYet(client, trainingIds)).size === 0 &&
      (await isLawWhole(db, { organizationId: actor.organizationId, what }));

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
              names: them.map(({ name }) => name),
              people: them.length,
              state:
                (ready.has(language) && ("ready" as const)) ||
                (onItsWay.has(language) && ("onItsWay" as const)) ||
                ("missing" as const),
            }))
            .toSorted((a, b) => b.people - a.people || a.language.localeCompare(b.language));

    const known = new Set([...ready, ...onItsWay, ...languages.map(({ language }) => language)]);

    const isByPhone = company.callsOn && channels?.includes("phone") === true;
    const isByChat = company.chatsOn && channels !== null;

    const inPerson = await findTaughtInPerson(client, {
      trainingIds: what.kind === "training" ? [what.trainingId] : [],
    });

    const [having, onTheirList, starting, hears, saidGroups] = await Promise.all([
      countHaving(client, { people, what }),
      countHaving(client, { people: coming, what }),
      findStarting(client, { now, organizationId: actor.organizationId, to, what }),
      findWhoHears(client, {
        exceptId: actor.personId,
        kind: "given",
        now,
        // Nobody is written to about a class that somebody else has to teach.
        personIds: inPerson.size > 0 ? [] : people.map(({ id }) => id),
      }),
      findGivenLaw(client, "trainingId" in what ? what : {}).then((law) =>
        readSaidGroups(client, { laws: [law], where: reachedWhere(to) }),
      ),
    ]);

    return {
      // Whoever was picked by name and starts on a day ahead is told apart, with the day.
      arriving: Math.max(0, coming.length - onTheirList - starting.length),
      currency: company.currency ?? getBillCurrency(company.country),
      hears,
      isReady,
      languages,
      lessonsToWrite: languages.some(({ state }) => state === "missing")
        ? await countToWrite(actor, editions)
        : null,
      mainLanguage: editions[0]?.language ?? null,
      otherLanguages:
        editions.length === 0 ? [] : company.languages.filter((language) => !known.has(language)),
      people: people.length - having,
      practice: pickChannel({ isByChat, isByPhone }),
      saidGroups,
      starting,
      whoHaveIt: having,
      words: ownWords && findWordsGap(ownWords, { main, now, people }),
    };
  },
  tool: false,
});
