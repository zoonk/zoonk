import { asc, db as database, foundRow } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import "server-only";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { hasLivePlan } from "../has-live-plan";
import { findWordsGaps } from "../languages/words-gap";
import { countWaitingForPlan } from "../money/_utils/teams-bill-settings";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { readPracticePerson } from "../pictures/read-practice-person";
import { readWaitingProposals } from "../proposals/see-proposals";
import { notExcusedOn } from "../work/_utils/not-excused";
import { findTaughtInPerson } from "../work/find-taught-in-person";
import { readCourseDecisions } from "./_utils/read-course-decisions";
import { readSignatures } from "./_utils/read-signatures";
import { findWhoseDay } from "./_utils/whose-day";
import { countStates } from "./_utils/work-state";
import { type DecisionOf, decisionSchema } from "./decision-contract";

const CLASS_WITHIN_DAYS = 21;
const MOST_PROPOSALS = 100;
const MOST_JOINING = 100;
/** As many as a cover shows. */
const FACES = 3;

async function readJoining(db: PeopleDb): Promise<DecisionOf<"join">[]> {
  const waiting = await db.query.teamsPeople.findMany({
    limit: MOST_JOINING,
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { approvedAt: { isNull: true }, leftOn: { isNull: true } },
    with: {
      groups: {
        limit: 1,
        orderBy: (row) => [asc(row.groupId), asc(row.personId)],
        with: { group: { columns: { name: true } } },
      },
    },
  });

  const people = waiting.map(({ email, groups, id, name }) => ({
    email,
    group: groups[0]?.group.name ?? null,
    id,
    name,
  }));

  return people.length > 0 ? [{ kind: "join", people }] : [];
}

async function readWaitingForPlan(
  organizationId: string,
  now: Date,
): Promise<DecisionOf<"plan">[]> {
  const count = await countWaitingForPlan(database, organizationId);

  return count > 0 && !(await hasLivePlan(organizationId, { now }))
    ? [{ count, kind: "plan" }]
    : [];
}

/** To this person alone, whoever else runs the company. */
async function readShown(db: PeopleDb, now: Date): Promise<DecisionOf<"shown">[]> {
  const shown = await db.query.teamsShownPractices.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { answeredAt: { isNull: true }, until: { gt: now } },
    with: { person: { columns: { id: true, name: true } }, situation: true },
  });

  const lookOf = await db.findLooks(shown.map(({ personId }) => personId));

  return shown.map(({ id, person, situation }) => ({
    from: { id: person.id, look: lookOf(person.id), name: person.name },
    id,
    kind: "shown",
    title: situation?.title ?? null,
    who: situation && readPracticePerson(situation),
  }));
}

/** What a colleague asked about a course, or said is wrong in it. A lesson that helped waits for nobody. */
async function readNotes(db: PeopleDb, personId: string): Promise<DecisionOf<"note">[]> {
  const notes = await db.query.teamsNotes.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { answeredAt: { isNull: true }, toId: personId },
  });

  const waiting = notes.filter(({ kind }) => kind !== "feedback");

  const fromIds = waiting.flatMap(({ fromId }) => fromId ?? []);

  const [titles, names, lookOf] = await Promise.all([
    db.query.teamsTrainings.findMany({
      columns: { id: true, title: true },
      where: { id: { in: waiting.flatMap(({ trainingId }) => trainingId ?? []) } },
    }),
    db.names.findMany({ where: { id: { in: fromIds } } }),
    db.findLooks(fromIds),
  ]);

  const findPerson = (id: string | null) => {
    const person = names.find((one) => one.id === id);
    return person ? { id: person.id, look: lookOf(person.id), name: person.name } : null;
  };

  return waiting.map(({ fromId, id, kind, trainingId, words }) => ({
    from: findPerson(fromId),
    id,
    isWrong: kind === "wrong",
    kind: "note",
    title: titles.find((training) => training.id === trainingId)?.title ?? null,
    words,
  }));
}

/** One that only they still have waits for nobody else: it's with what was given to them. */
async function readClasses(
  { db, personId: mine }: { db: PeopleDb; personId: string },
  today: Date,
): Promise<DecisionOf<"class">[]> {
  const works = await db.query.teamsWorks.findMany({
    columns: { doneOn: true, dueOn: true, personId: true, startedOn: true },
    // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
    orderBy: { dueOn: "asc", training: { title: "asc" }, id: "asc" },
    where: {
      doneOn: { isNull: true },
      dueOn: { lt: new Date(today.getTime() + CLASS_WITHIN_DAYS * MS_PER_DAY) },
      person: { leftOn: { isNull: true }, ...hereOn(today) },
      training: { cardId: { isNotNull: true } },
      ...notExcusedOn(today),
    },
    with: { training: { columns: { ...PICTURED_TRAINING, id: true, title: true } } },
  });

  const [pictureOf, inPerson] = await Promise.all([
    readPictures(works.map(({ training }) => training)),
    findTaughtInPerson(db, { trainingIds: works.flatMap(({ training }) => training?.id ?? []) }),
  ]);

  return [...Map.groupBy(works, ({ training }) => training?.id ?? "").values()].flatMap((them) => {
    const [first] = them;
    const { dueOn, people } = findWhoseDay(them, today);

    return first?.training &&
      first.dueOn &&
      inPerson.has(first.training.id) &&
      them.some(({ personId }) => personId !== mine)
      ? [
          {
            dueOn: dueOn ?? first.dueOn,
            id: first.training.id,
            kind: "class" as const,
            picture: pictureOf(first.training),
            title: first.training.title,
            toGo: countStates(people).people,
          },
        ]
      : [];
  });
}

async function readOtherLanguages(db: PeopleDb, now: Date): Promise<DecisionOf<"otherLanguage">[]> {
  const { languages } = foundRow(await db.query.teamsCompanies.findFirst());
  const gaps = await findWordsGaps(db, { main: languages[0] ?? DEFAULT_LOCALE, now });

  const trainings = await db.query.teamsTrainings.findMany({
    columns: { ...PICTURED_TRAINING, id: true, title: true },
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: { id: { in: [...gaps.keys()] } },
  });

  const missingOf = new Map(
    [...gaps].map(([id, { readers }]) => [id, readers.filter(({ state }) => state === "missing")]),
  );

  const listShown = (id: string) =>
    (missingOf.get(id) ?? [])
      .flatMap(({ ids, names }) => names.map((name, index) => ({ id: ids[index] ?? "", name })))
      .slice(0, FACES);

  const [pictureOf, lookOf] = await Promise.all([
    readPictures(trainings),
    db.findLooks(trainings.flatMap(({ id }) => listShown(id).map((person) => person.id))),
  ]);

  return trainings.flatMap((training) => {
    const { id, title } = training;
    const gap = gaps.get(id);
    const readers = missingOf.get(id) ?? [];

    return gap && readers.length > 0
      ? [
          {
            gap: { ...gap, readers },
            id,
            kind: "otherLanguage" as const,
            people: listShown(id).map((person) => ({ ...person, look: lookOf(person.id) })),
            picture: pictureOf(training),
            title,
          },
        ]
      : [];
  });
}

async function readProposals(
  db: PeopleDb,
  organizationId: string,
): Promise<DecisionOf<"proposal">[]> {
  const waiting = await readWaitingProposals(db, { organizationId, take: MOST_PROPOSALS });

  return waiting.map(({ at: since, id, kind: what, title, via }) => ({
    id,
    kind: "proposal",
    since,
    title,
    via,
    what,
  }));
}

async function readFor<Read>(isAsked: boolean, read: () => Promise<Read[]>): Promise<Read[]> {
  return isAsked ? read() : [];
}

/** All that waits for whoever is asking, by what they are there. What was given to them is `seeToday`'s. */
export const seeHome = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeHome",
  needs: "works",
  output: z.object({ decisions: z.array(decisionSchema), today: z.date() }),
  reach: "people",
  run: async ({ actor, db, now }) => {
    const { organizationId, personId } = actor;
    const { today } = await readToday(db, now);
    const leads = holdsNeed(actor, "leads");
    const runs = holdsNeed(actor, "runs");

    const found = await Promise.all([
      readFor(leads, () => readJoining(db)),
      readFor(runs, () => readWaitingForPlan(organizationId, now)),
      readFor(runs, () => readOtherLanguages(db, now)),
      readNotes(db, personId),
      readShown(db, now),
      readFor(runs, () => readClasses({ db, personId }, today)),
      readFor(runs, async () => {
        const signatures = await readSignatures(db, { now, organizationId });
        return signatures.count > 0 ? [{ ...signatures, kind: "signatures" as const }] : [];
      }),
      readCourseDecisions({ actor, db }, today),
      readFor(holdsNeed(actor, "writes"), () => readProposals(db, organizationId)),
    ]);

    return { decisions: found.flat(), today };
  },
  tool: false,
});
