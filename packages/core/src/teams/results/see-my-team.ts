import { type TeamsWork, asc, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type TeamsActor } from "../access/teams-actor";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { PICTURED_SITUATION, PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { getEdition } from "../trainings/get-edition";
import { findTaughtInPerson } from "../work/find-taught-in-person";
import { readTopics } from "./_utils/read-topics";
import { toState, workStateSchema } from "./_utils/work-state";

const MOST_THINGS = 3;
const RECENT_DAYS = 45;

const MOST_PEOPLE = 60;

const waitingSchema = shownPersonSchema.extend({ dueOn: z.date().nullable() });

const rowSchema = shownPersonSchema.extend({ states: z.array(workStateSchema.nullable()) });

const thingSchema = z.object({
  id: uuidSchema(),
  isRequired: z.boolean(),
  kind: z.enum(["situation", "training"]),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
});

const shownSchema = z.object({ from: z.string(), id: uuidSchema(), title: z.string().nullable() });

async function readMinutes(
  { id, open }: { id: string; open: readonly Pick<TeamsWork, "kind" | "plannedMinutes">[] },
  { organizationId }: Pick<TeamsActor, "organizationId">,
): Promise<number | null> {
  const planned = open.find(({ plannedMinutes }) => plannedMinutes)?.plannedMinutes;

  if (planned || open[0]?.kind !== "training") {
    return planned ?? null;
  }

  const edition = await getEdition({ language: null, organizationId, trainingId: id });
  const minutes = edition?.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);
  return minutes || null;
}

export const seeMyTeam = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeMyTeam",
  needs: "leads",
  output: z.object({
    hard: z.string().nullable(),
    more: z.int(),
    now: thingSchema
      .extend({
        isInPerson: z.boolean(),
        minutes: z.int().nullable(),
        people: z.array(waitingSchema),
      })
      .nullable(),
    people: z.array(rowSchema),
    shown: z.array(shownSchema),
    things: z.array(thingSchema),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ actor, db, now }) => {
    const since = new Date(now.getTime() - RECENT_DAYS * MS_PER_DAY);

    const [people, total, works, topics, shown, { today }] = await Promise.all([
      db.query.teamsPeople.findMany({
        columns: { id: true, name: true },
        limit: MOST_PEOPLE,
        orderBy: (row) => [asc(row.name), asc(row.id)],
        where: { id: { ne: actor.personId }, leftOn: { isNull: true } },
      }),
      db.$count(
        tables.teamsPeople,
        matching.teamsPeople({ id: { ne: actor.personId }, leftOn: { isNull: true } }),
      ),
      db.query.teamsWorks.findMany({
        orderBy: (row) => [asc(row.dueOn), asc(row.createdAt), asc(row.id)],
        where: {
          OR: [{ doneOn: { isNull: true } }, { doneOn: { gte: since } }],
          kind: { in: ["situation", "training"] },
          person: { leftOn: { isNull: true } },
          personId: { ne: actor.personId },
        },
        with: {
          person: { columns: { id: true, name: true } },
          situation: { columns: { ...PICTURED_SITUATION, id: true, title: true } },
          training: { columns: { ...PICTURED_TRAINING, id: true, title: true } },
        },
      }),
      readTopics(db, { actor, trainingId: null }),
      db.query.teamsShownPractices.findMany({
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { answeredAt: { isNull: true }, until: { gt: now } },
        with: { person: { columns: { id: true, name: true } }, situation: true },
      }),
      readToday(db, now),
    ]);

    const byThing = Map.groupBy(
      works,
      ({ situationId, trainingId }) => trainingId ?? situationId ?? "",
    );

    const ordered = [...byThing]
      .map(([id, given]) => ({ given, id, open: given.filter(({ doneOn }) => !doneOn) }))
      .toSorted((a, b) => Number(b.open.length > 0) - Number(a.open.length > 0));

    const pictureOf = await readPictures(
      works.flatMap(({ situation, training }) => [training, situation]),
    );

    const toThing = ({ given, id }: { given: typeof works; id: string }) => {
      const [first] = given;

      return {
        id,
        isRequired: Boolean(first?.training?.cardId),
        kind: first?.trainingId ? ("training" as const) : ("situation" as const),
        picture: pictureOf(first?.training, first?.situation),
        title: first?.training?.title ?? first?.situation?.title ?? "",
      };
    };

    const things = ordered.slice(0, MOST_THINGS);
    const nearest = ordered.find(({ open }) => open.length > 0);

    const [inPerson, lookOf] = await Promise.all([
      findTaughtInPerson(db, { trainingIds: nearest ? [nearest.id] : [] }),
      db.findLooks([
        ...people.map(({ id }) => id),
        ...(nearest?.open ?? []).map(({ personId }) => personId),
      ]),
    ]);

    return {
      hard: topics.hard[0] ?? null,
      more: Math.max(0, total - people.length),
      now: nearest
        ? {
            ...toThing(nearest),
            isInPerson: inPerson.has(nearest.id),
            minutes: await readMinutes(nearest, actor),
            people: nearest.open
              .map(({ dueOn, person }) => ({ ...person, dueOn, look: lookOf(person.id) }))
              .toSorted(byName),
          }
        : null,
      people: people.map(({ id, name }) => ({
        id,
        look: lookOf(id),
        name,
        states: things.map(({ given }) => {
          const theirs = given.filter(({ personId }) => personId === id);
          return theirs.length > 0 ? toState(theirs) : null;
        }),
      })),
      shown: shown.map(({ id, person, situation }) => ({
        from: person.name,
        id,
        title: situation?.title ?? null,
      })),
      things: things.map((thing) => toThing(thing)),
      today,
    };
  },
  tool: false,
});
