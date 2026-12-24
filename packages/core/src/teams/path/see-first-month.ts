import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { isAwayOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { findWeek, isOver, readMonth, readMonths } from "./_utils/read-month";
import { monthItemSchema } from "./month-contract";

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

/** One new person, for whoever leads them: what they want to show, the lead's own part, then theirs. */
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
    /** Whoever is asking, whose own part comes first. */
    me: uuidSchema(),
    name: z.string(),
    /** The practices they picked to show whoever asks, with no answer yet. */
    shown: z.array(z.object({ id: uuidSchema(), title: z.string().nullable() })),
    today: z.date(),
    week: z.int(),
    weeks: z.int(),
  }),
  reach: "people",
  run: async ({ actor: { organizationId, personId: me }, db, now }, { personId }) => {
    const [person, shown, { today }] = await Promise.all([
      db.teamsPerson.findFirst({
        include: { buddy: { select: { id: true, name: true } } },
        where: { id: personId, leftOn: null },
      }),
      db.teamsShownPractice.findMany({
        include: { situation: { select: { title: true } } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        where: { answeredAt: null, personId, until: { gt: now } },
      }),
      readToday(db, now),
    ]);

    const month =
      person && (await readMonth(systemDb(prisma, organizationId), { personId, today }));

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

/** Whoever is in their first month, of the people whoever asks leads. */
export const listNewPeople = defineTeamsRead({
  input: z.strictObject({}),
  name: "listNewPeople",
  needs: "leads",
  output: z.array(namedSchema.extend({ week: z.int(), weeks: z.int() })),
  reach: "people",
  run: async ({ actor: { organizationId, personId: me }, db, now }) => {
    const { today } = await readToday(db, now);

    const people = await db.teamsPerson.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
      where: {
        id: { not: me },
        leftOn: null,
        works: { some: { assignment: { pathId: { not: null } }, dueOn: { gte: today } } },
      },
    });

    const months = await readMonths(systemDb(prisma, organizationId), {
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
