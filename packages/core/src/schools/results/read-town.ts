import "server-only";
import { foundRow } from "@zoonk/db";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolReach } from "../access/reach";
import { type SchoolFacts } from "../access/school-facts";
import { POINT_COLUMNS, pointsBetween } from "./read-points";
import { type TownSquare, readEveryDay, readRound } from "./read-town-counts";
import { listRoundTests, listRoundsOver } from "./town-rounds";
import { EVERY_DAY } from "./town-source";

const MONTHS = 3;

export const askedTownSchema = z.strictObject({
  schoolId: uuidSchema().describe("The town's"),
  source: z
    .union([z.literal(EVERY_DAY), uuidSchema()])
    .nullable()
    .describe(
      "A test the town gave, by its id. The newest that's over, or every day, when nobody says",
    ),
});

type Reading = { now: Date; reach: SchoolReach; schools: readonly SchoolFacts[] };

/** The first day of the month that many months before another's. */
const monthsBefore = (day: Date, months: number) =>
  new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() - months, 1));

export async function readTown(
  { now, reach, schools }: Reading,
  {
    isClose,
    schoolId: townId,
    source,
    square,
  }: z.output<typeof askedTownSchema> & { isClose: boolean; square: TownSquare | null },
) {
  const inside = schools.filter(({ id }) => id !== townId);
  const town = foundRow(schools.find(({ id }) => id === townId));
  const rounds = await listRoundsOver({ now, reach, schools, townId });

  const round =
    source === EVERY_DAY ? undefined : (rounds.find(({ id }) => id === source) ?? rounds[0]);

  const asked = { isClose, reach, schoolIds: inside.map(({ id }) => id), square };
  const today = parseIsoDay(getIsoDay({ now, timeZone: town.timeZone }));

  // How they write is of every day, and no test a town gives asks it.
  const points = round
    ? []
    : await reach.resultTallies.findMany({
        columns: POINT_COLUMNS,
        where: {
          ...pointsBetween({ from: monthsBefore(today, MONTHS - 1), to: today }),
          schoolId: { in: asked.schoolIds },
          ...square,
        },
      });

  const counted = round
    ? await readRound({ ...asked, tests: await listRoundTests({ isClose, reach, round, square }) })
    : await readEveryDay({
        ...asked,
        before: monthsBefore(today, MONTHS * 2 - 1),
        from: monthsBefore(today, MONTHS - 1),
      });

  return { counted, inside, points, round: round ?? null, rounds, town };
}
