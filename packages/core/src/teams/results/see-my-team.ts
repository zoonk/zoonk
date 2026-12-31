import { type TeamsWork, asc } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { practicePersonSchema, readPracticePerson } from "../pictures/read-practice-person";
import { toState, workStateSchema } from "./_utils/work-state";

/** What was finished longer ago isn't news to whoever leads them. */
const RECENT_DAYS = 45;
const MOST_THINGS = 12;
const MOST_PEOPLE = 1000;

/** With more people than this, only what has a day soon is worth a column. */
export const LARGE_TEAM = 30;
const SOON_DAYS = 14;

const thingSchema = z.object({
  id: uuidSchema(),
  kind: z.enum(["situation", "training"]),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
  who: practicePersonSchema.nullable(),
});

const personSchema = shownPersonSchema.extend({
  /** One for each thing. Null for what they weren't given. */
  states: z.array(workStateSchema.nullable()),
});

type Given = Pick<TeamsWork, "doneOn" | "dueOn">;

const getNearest = (given: readonly Given[]) =>
  Math.min(...given.map(({ doneOn, dueOn }) => (doneOn || !dueOn ? Infinity : dueOn.getTime())));

const isOpen = (given: readonly Given[]) => given.some(({ doneOn }) => !doneOn);

/** What somebody still has comes first, by its nearest day. */
function byNearest(a: readonly Given[], b: readonly Given[]): number {
  const [first, second] = [getNearest(a), getNearest(b)];

  return Number(isOpen(b)) - Number(isOpen(a)) || (first === second ? 0 : first - second);
}

export const seeMyTeam = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeMyTeam",
  needs: "leads",
  output: z.object({
    groups: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    people: z.array(personSchema),
    things: z.array(thingSchema),
  }),
  reach: "people",
  run: async ({ actor: { leads, personId }, db, now }) => {
    const { today } = await readToday(db, now);
    const others = { id: { ne: personId }, leftOn: { isNull: true } } as const;

    const [groups, people] = await Promise.all([
      db.query.teamsGroups.findMany({
        columns: { id: true, name: true },
        orderBy: (row) => [asc(row.name), asc(row.id)],
        where: { id: { in: [...leads] } },
      }),
      db.query.teamsPeople.findMany({
        columns: { id: true, name: true },
        limit: MOST_PEOPLE,
        orderBy: (row) => [asc(row.name), asc(row.id)],
        where: others,
      }),
    ]);

    const works = await db.query.teamsWorks.findMany({
      columns: {
        doneOn: true,
        dueOn: true,
        personId: true,
        situationId: true,
        startedOn: true,
        trainingId: true,
      },
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: {
        OR: [{ doneOn: { isNull: true } }, { doneOn: { gte: addDays(today, -RECENT_DAYS) } }],
        kind: { in: ["situation", "training"] },
        person: others,
      },
    });

    const until = addDays(today, SOON_DAYS).getTime();
    const isLarge = people.length > LARGE_TEAM;

    const given = [
      ...Map.groupBy(works, (work) => work.trainingId ?? work.situationId ?? "").entries(),
    ]
      .filter(([, them]) => !isLarge || getNearest(them) <= until)
      .toSorted(([, a], [, b]) => byNearest(a, b))
      .slice(0, MOST_THINGS);

    const ids = given.map(([id]) => id);

    const [trainings, situations, lookOf] = await Promise.all([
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

    const things = given.flatMap(([id, them]) => {
      const training = trainings.find((one) => one.id === id);
      const situation = situations.find((one) => one.id === id);
      const about = training ?? situation;

      return about
        ? [
            {
              byPerson: Map.groupBy(them, (work) => work.personId),
              thing: {
                id,
                kind: training ? ("training" as const) : ("situation" as const),
                picture: pictureOf(training, situation),
                title: about.title,
                who: situation ? readPracticePerson(situation) : null,
              },
            },
          ]
        : [];
    });

    return {
      groups,
      people: people.map(({ id, name }) => ({
        id,
        look: lookOf(id),
        name,
        states: things.map(({ byPerson }) => {
          const theirs = byPerson.get(id);
          return theirs ? toState(theirs) : null;
        }),
      })),
      things: things.map(({ thing }) => thing),
    };
  },
  tool: false,
});
