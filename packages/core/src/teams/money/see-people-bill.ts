import "server-only";
import { asc, db } from "@zoonk/db";
import { earliest, latest } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { shownPersonSchema } from "../people/person-look-contract";
import { listPlanStays } from "./_utils/charge-people";
import { countDays, countDaysOfEach, countFreeDays, splitPeopleCents } from "./_utils/people-days";
import { type TeamMonth, readTeamMonths } from "./_utils/read-team-month";
import { listStays } from "./_utils/teams-bill-settings";

const cents = z.int().nonnegative();

const listedSchema = shownPersonSchema.extend({
  cents,
  days: z.int().positive().describe("The ones charged: a day one person was alone is free"),
  firstDay: z.date(),
  /** Every day this bill is for. */
  isWhole: z.boolean(),
  lastDay: z.date(),
});

type Listed = Omit<z.infer<typeof listedSchema>, "look">;

type Stay = Awaited<ReturnType<typeof listStays>>[number];

/** By whom, each with what their days come to, as if nobody else came or left in a month that's going on. */
function listWhoPays(
  { organizationId, peopleDays, personCents }: TeamMonth & { personCents: number },
  { nameOf, stays }: { nameOf: ReadonlyMap<string, string>; stays: readonly Stay[] },
): { freeDays: number; people: Listed[] } {
  const { charged, closed, closedAt, month } = peopleDays;
  const theirs = listPlanStays(stays, { closedAt, organizationId });

  const counting = {
    closed,
    days: charged,
    stays: theirs.map(({ fromDay, toDay }) => ({ from: fromDay, to: toDay })),
  };

  const days = countDaysOfEach(counting);
  const shares = splitPeopleCents({ days, month, personCents });

  const counted = theirs.flatMap((stay, index) => {
    const count = days[index] ?? 0;
    return count > 0 ? [{ cents: shares[index] ?? 0, days: count, stay }] : [];
  });

  const people = [...Map.groupBy(counted, ({ stay }) => stay.personId)].flatMap(([id, some]) => {
    const name = nameOf.get(id);

    if (name === undefined) {
      return [];
    }

    const firstDay = latest(charged.from, earliest(...some.map(({ stay }) => stay.fromDay)));

    const lastDay = earliest(
      charged.to,
      latest(...some.map(({ stay }) => stay.toDay ?? charged.to)),
    );

    return [
      {
        cents: some.reduce((sum, one) => sum + one.cents, 0),
        days: some.reduce((sum, one) => sum + one.days, 0),
        firstDay,
        id,
        isWhole: some.length === 1 && firstDay <= charged.from && lastDay >= charged.to,
        lastDay,
        name,
      },
    ];
  });

  return { freeDays: countFreeDays(counting), people };
}

/** One of their bills by its first day, person by person. It changes nothing: every cent is the bill's own. */
export const seePeopleBill = defineTeamsRead({
  input: z.strictObject({ firstDay: z.iso.date() }),
  name: "seePeopleBill",
  needs: "owns",
  output: z.object({
    cents,
    closedDays: z.array(z.object({ firstDay: z.date(), lastDay: z.date() })),
    currency: z.string(),
    firstDay: z.date(),
    freeDays: z.int().nonnegative().describe("One person was alone, which nobody pays for"),
    lastDay: z.date(),
    monthDays: z.int().positive().describe("The price is for all of these"),
    otherCents: z
      .int()
      .describe(
        "What the bill has beyond these people: whoever isn't kept anymore, or changed later",
      ),
    people: z.array(listedSchema),
    personCents: cents,
  }),
  reach: "people",
  run: async ({ actor: { organizationId }, db: client, now }, { firstDay }) => {
    const { months } = await readTeamMonths(db, { now, organizationIds: [organizationId] });

    const month = months.find((one) => one.firstDay.getTime() === new Date(firstDay).getTime());

    if (!month || month.personCents === null) {
      return refuse("noBill");
    }

    const { charged } = month.peopleDays;
    const { personCents } = month;

    const [stays, named] = await Promise.all([
      listStays(db, [{ endsAt: charged.to, organizationId, startsAt: charged.from }]),
      client.query.teamsPeople.findMany({
        columns: { id: true, name: true },
        orderBy: (row) => [asc(row.name), asc(row.id)],
      }),
    ]);

    const { freeDays, people } = listWhoPays(
      { ...month, personCents },
      { nameOf: new Map(named.map(({ id, name }) => [id, name])), stays },
    );

    const lookOf = await client.findLooks(people.map(({ id }) => id));

    return {
      cents: month.people.cents,
      closedDays: month.closedDays,
      currency: month.currency,
      firstDay: month.firstDay,
      freeDays,
      lastDay: month.lastDay,
      monthDays: countDays(month.peopleDays.month),
      otherCents: month.people.cents - people.reduce((sum, one) => sum + one.cents, 0),
      people: people
        .map((person) => ({ ...person, look: lookOf(person.id) }))
        .toSorted((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
      personCents,
    };
  },
  tool: false,
});
