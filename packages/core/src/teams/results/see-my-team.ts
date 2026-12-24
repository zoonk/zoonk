import "server-only";
import { type TeamsWork } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { type TeamsActor } from "../access/teams-actor";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { getEdition } from "../trainings/get-edition";
import { readTopics } from "./_utils/read-topics";
import { toState, workStateSchema } from "./_utils/work-state";

const MOST_THINGS = 3;
const RECENT_DAYS = 45;

/** A team is read whole, and one of hundreds is read course by course. */
const MOST_PEOPLE = 60;

const personSchema = z.object({ id: uuidSchema(), name: z.string() });

/** Whoever still has something, with their own day for it. */
const waitingSchema = personSchema.extend({ dueOn: z.date().nullable() });

/** One state for each of the page's things, in order. Null for whoever it wasn't given to. */
const rowSchema = personSchema.extend({ states: z.array(workStateSchema.nullable()) });

const thingSchema = z.object({
  /** The training's or the situation's. */
  id: uuidSchema(),
  isRequired: z.boolean(),
  kind: z.enum(["situation", "training"]),
  title: z.string(),
});

const shownSchema = z.object({ from: z.string(), id: uuidSchema(), title: z.string().nullable() });

/** What it takes. Nobody's work says it before somebody begins, so the course does. */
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

/** Read in thirty seconds: who still has the nearest thing, then one line for each person. */
export const seeMyTeam = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeMyTeam",
  needs: "leads",
  output: z.object({
    hard: z.string().nullable(),
    /** More people than this page lists. */
    more: z.int(),
    /** The nearest thing somebody still has, and who, each with their day. Null when nothing is open. */
    now: thingSchema
      .extend({ minutes: z.int().nullable(), people: z.array(waitingSchema) })
      .nullable(),
    people: z.array(rowSchema),
    /** Whoever wants to show them a practice. */
    shown: z.array(shownSchema),
    things: z.array(thingSchema),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ actor, db, now }) => {
    const since = new Date(now.getTime() - RECENT_DAYS * MS_PER_DAY);

    const [people, total, works, topics, shown, { today }] = await Promise.all([
      db.teamsPerson.findMany({
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true, name: true },
        take: MOST_PEOPLE,
        where: { id: { not: actor.personId }, leftOn: null },
      }),
      db.teamsPerson.count({ where: { id: { not: actor.personId }, leftOn: null } }),
      db.teamsWork.findMany({
        include: {
          person: { select: { id: true, name: true } },
          situation: { select: { id: true, title: true } },
          training: { select: { cardId: true, id: true, title: true } },
        },
        orderBy: [{ dueOn: { nulls: "last", sort: "asc" } }, { createdAt: "asc" }, { id: "asc" }],
        where: {
          OR: [{ doneOn: null }, { doneOn: { gte: since } }],
          kind: { in: ["situation", "training"] },
          person: { leftOn: null },
          personId: { not: actor.personId },
        },
      }),
      readTopics(db, { actor, trainingId: null }),
      db.teamsShownPractice.findMany({
        include: { person: { select: { id: true, name: true } }, situation: true },
        orderBy: [{ createdAt: "asc" }],
        where: { answeredAt: null, until: { gt: now } },
      }),
      readToday(db, now),
    ]);

    const byThing = Map.groupBy(
      works,
      ({ situationId, trainingId }) => trainingId ?? situationId ?? "",
    );

    // What somebody still has comes first, the nearest day before the others.
    const ordered = [...byThing]
      .map(([id, given]) => ({ given, id, open: given.filter(({ doneOn }) => !doneOn) }))
      .toSorted((a, b) => Number(b.open.length > 0) - Number(a.open.length > 0));

    const toThing = ({ given, id }: { given: typeof works; id: string }) => {
      const [first] = given;

      return {
        id,
        isRequired: Boolean(first?.training?.cardId),
        kind: first?.trainingId ? ("training" as const) : ("situation" as const),
        title: first?.training?.title ?? first?.situation?.title ?? "",
      };
    };

    const things = ordered.slice(0, MOST_THINGS);
    const nearest = ordered.find(({ open }) => open.length > 0);

    return {
      hard: topics.hard[0] ?? null,
      more: Math.max(0, total - people.length),
      now: nearest
        ? {
            ...toThing(nearest),
            minutes: await readMinutes(nearest, actor),
            people: nearest.open
              .map(({ dueOn, person }) => ({ ...person, dueOn }))
              .toSorted(byName),
          }
        : null,
      people: people.map(({ id, name }) => ({
        id,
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
