import "server-only";
import { asc, db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { isAwayOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { IN_A_MONTH } from "./_utils/in-a-month";
import { findWeek, isOver, readMonth, readMonths } from "./_utils/read-month";
import { monthItemSchema } from "./month-contract";

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

export const seeFirstMonth = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeFirstMonth",
  needs: "leads",
  output: z.object({
    awayUntil: z.date().nullable(),
    buddy: namedSchema.extend({ met: z.int(), until: z.date().nullable() }).nullable(),
    id: uuidSchema(),
    isAway: z.boolean(),
    items: z.array(monthItemSchema),
    me: uuidSchema(),
    name: z.string(),
    shown: z.array(z.object({ id: uuidSchema(), title: z.string().nullable() })),
    today: z.date(),
    week: z.int(),
    weeks: z.int(),
  }),
  reach: "people",
  run: async ({ actor: { organizationId, personId: me }, db: client, now }, { personId }) => {
    const [person, shown, { today }] = await Promise.all([
      client.query.teamsPeople.findFirst({
        with: { buddy: { columns: { id: true, name: true } } },
        where: { id: personId, leftOn: { isNull: true } },
      }),
      client.query.teamsShownPractices.findMany({
        with: { situation: { columns: { title: true } } },
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { answeredAt: { isNull: true }, personId, until: { gt: now } },
      }),
      readToday(client, now),
    ]);

    const month = person && (await readMonth(systemDb(db, organizationId), { personId, today }));

    if (!person || !month) {
      return notThere();
    }

    const { awayUntil, buddy, buddyUntil } = person;

    return {
      awayUntil,
      buddy: buddy && {
        ...buddy,
        met: month.items.filter(
          ({ doneOn, kind, who }) => kind === "meet" && doneOn !== null && who?.id === buddy.id,
        ).length,
        until: buddyUntil,
      },
      id: person.id,
      isAway: isAwayOn(today, person),
      items: month.items,
      me,
      name: person.name,
      shown: shown.map(({ id, situation }) => ({ id, title: situation?.title ?? null })),
      today,
      ...findWeek(month, today),
    };
  },
  tool: false,
});

export const listNewPeople = defineTeamsRead({
  input: z.strictObject({}),
  name: "listNewPeople",
  needs: "leads",
  output: z.array(namedSchema.extend({ week: z.int(), weeks: z.int() })),
  reach: "people",
  run: async ({ actor: { organizationId, personId: me }, db: client, now }) => {
    const { today } = await readToday(client, now);

    const people = await client.query.teamsPeople.findMany({
      columns: { id: true, name: true },
      orderBy: (row) => [asc(row.name), asc(row.id)],
      where: {
        id: { ne: me },
        leftOn: { isNull: true },
        works: { ...IN_A_MONTH, dueOn: { gte: today } },
      },
    });

    const months = await readMonths(systemDb(db, organizationId), {
      personIds: people.map(({ id }) => id),
      today,
    });

    return people.flatMap((person) => {
      const month = months.get(person.id);
      return month && !isOver(month, today) ? [{ ...person, ...findWeek(month, today) }] : [];
    });
  },
  tool: false,
});
