import { type TeamsWork, asc } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { searchByWords } from "@zoonk/utils/word-search";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { readDrawnPerson } from "../pictures/drawn-person";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { thingSchema } from "../pictures/thing-contract";
import { readCoverage } from "../required/_utils/coverage";
import { getCourseStates, toState, workStateSchema } from "./_utils/work-state";

/** What was finished longer ago isn't news to whoever leads them. */
const RECENT_DAYS = 45;
const MOST_THINGS = 12;
const MOST_PEOPLE = 1000;
const MAX_SEARCH = 80;

/** With more people than this, only what has a day soon is worth a column. */
const LARGE_TEAM = 30;
const SOON_DAYS = 14;

const personSchema = shownPersonSchema.extend({
  /** Their first day, while it's ahead: nothing is theirs before it. */
  startsOn: z.date().nullable(),
  /** One for each thing. Null for what they weren't given. */
  states: z.array(workStateSchema.nullable()),
});

const WORK = {
  doneOn: true,
  dueOn: true,
  personId: true,
  situationId: true,
  startedOn: true,
  trainingId: true,
} as const;

type Given = Pick<TeamsWork, "doneOn" | "dueOn">;

const getNearest = (given: readonly Given[]) =>
  Math.min(...given.map(({ doneOn, dueOn }) => (doneOn || !dueOn ? Infinity : dueOn.getTime())));

const isOpen = (given: readonly Given[]) => given.some(({ doneOn }) => !doneOn);

/** What somebody still has comes first, by its nearest day. */
function byNearest(a: readonly Given[], b: readonly Given[]): number {
  const [first, second] = [getNearest(a), getNearest(b)];

  return Number(isOpen(b)) - Number(isOpen(a)) || (first === second ? 0 : first - second);
}

/**
 * Everybody in the teams somebody leads, themselves first: a team's page, whoever a course is given to and a course's
 * own count have them in it too, so all of them say one number.
 */
export const seeMyTeam = defineTeamsRead({
  input: z.strictObject({ search: z.string().trim().max(MAX_SEARCH).optional() }),
  name: "seeMyTeam",
  needs: "leads",
  output: z.object({
    groups: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    people: z.array(personSchema),
    things: z.array(thingSchema),
    /** Of everybody found, whom `people` may not hold all of. */
    total: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ actor: { leads, personId }, db, now }, { search }) => {
    const { today } = await readToday(db, now);
    const here = { leftOn: { isNull: true } } as const;

    const [groups, team] = await Promise.all([
      db.query.teamsGroups.findMany({
        columns: { id: true, name: true },
        orderBy: (row) => [asc(row.name), asc(row.id)],
        where: { id: { in: [...leads] } },
      }),
      db.query.teamsPeople.findMany({
        columns: { firstDay: true, id: true, name: true },
        orderBy: (row) => [asc(row.name), asc(row.id)],
        where: here,
      }),
    ]);

    const isLead = (id: string) => id === personId;
    // Leading nobody yet, their own work is what Home shows them already.
    const everybody = team.some(({ id }) => !isLead(id)) ? team : [];

    const recent = addDays(today, -RECENT_DAYS);

    const works = await db.query.teamsWorks.findMany({
      columns: WORK,
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: {
        OR: [{ doneOn: { isNull: true } }, { doneOn: { gte: recent } }],
        kind: { in: ["situation", "training"] },
        person: here,
      },
    });

    const until = addDays(today, SOON_DAYS).getTime();
    const isLarge = everybody.length > LARGE_TEAM;

    const given = [
      ...Map.groupBy(works, (work) => work.trainingId ?? work.situationId ?? "").entries(),
    ]
      // What only they have is theirs to do, and no column for a team.
      .filter(([, them]) => them.some((work) => !isLead(work.personId)))
      .filter(([, them]) => !isLarge || getNearest(them) <= until)
      .toSorted(([, a], [, b]) => byNearest(a, b))
      .slice(0, MOST_THINGS);

    const ids = given.map(([id]) => id);
    const trainingIds = given.flatMap(([id, [first]]) => (first?.trainingId ? [id] : []));

    const named = search
      ? searchByWords(everybody, { search, toText: ({ name }) => name })
      : everybody;

    const shownOf = Map.groupBy(
      given.flatMap(([, them]) => them),
      (work) => work.personId,
    );

    // Whoever has something to do comes first where only some fit, so they're never the ones left out.
    const people = named
      .toSorted(
        (a, b) =>
          Number(isLead(b.id)) - Number(isLead(a.id)) ||
          (isLarge ? byNearest(shownOf.get(a.id) ?? [], shownOf.get(b.id) ?? []) : 0),
      )
      .slice(0, MOST_PEOPLE);

    const [coverage, earlier, trainings, situations, lookOf] = await Promise.all([
      readCoverage(db, { today, trainingIds }),
      // Without who did it longer ago, a practice's column says they never had it.
      db.query.teamsWorks.findMany({
        columns: WORK,
        where: {
          doneOn: { lt: recent },
          kind: "situation",
          person: here,
          situationId: { in: ids },
        },
      }),
      db.query.teamsTrainings.findMany({
        columns: { ...PICTURED_TRAINING, id: true, title: true },
        where: { id: { in: ids } },
      }),
      db.query.teamsSituations.findMany({
        columns: { id: true, page: true, readyId: true, title: true },
        where: { id: { in: ids } },
      }),
      db.findLooks(people.map(({ id }) => id)),
    ]);

    const pictureOf = await readPictures([...trainings, ...situations]);

    const earlierOf = Map.groupBy(earlier, ({ situationId }) => situationId);

    const readPracticeStates = (id: string, recently: readonly (typeof works)[number][]) =>
      new Map(
        [...Map.groupBy([...recently, ...(earlierOf.get(id) ?? [])], (work) => work.personId)].map(
          ([whose, rounds]) => [whose, toState(rounds)],
        ),
      );

    const things = given.flatMap(([id, them]) => {
      const training = trainings.find((one) => one.id === id);
      const situation = situations.find((one) => one.id === id);
      const about = training ?? situation;

      return about
        ? [
            {
              stateOf: training ? getCourseStates(coverage(id)) : readPracticeStates(id, them),
              thing: {
                id,
                kind: training ? ("training" as const) : ("situation" as const),
                picture: pictureOf(training, situation),
                title: about.title,
                who: readDrawnPerson(situation),
              },
            },
          ]
        : [];
    });

    return {
      groups,
      people: people.map(({ firstDay, id, name }) => ({
        id,
        look: lookOf(id),
        name,
        startsOn: firstDay && firstDay > today ? firstDay : null,
        states: things.map(({ stateOf }) => stateOf.get(id) ?? null),
      })),
      things: things.map(({ thing }) => thing),
      total: named.length,
    };
  },
  tool: false,
});
