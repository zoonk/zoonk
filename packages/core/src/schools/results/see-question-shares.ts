import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { isWindowOver } from "../tests/may-read-results";
import { FEWEST_STUDENTS } from "./small-groups";

/** How many got each question of a test for many classes right, once its last day is over everywhere. */
export const listQuestionShares = defineSchoolList({
  area: "results",
  from: ({ isTown, schoolId }) => (isTown ? { town: schoolId } : { school: schoolId }),
  input: z.strictObject({
    /** A town's office adds up its schools, and a school its own classes. */
    isTown: z.boolean(),
    roundTestId: uuidSchema(),
    schoolId: uuidSchema().describe("The office that made it"),
  }),
  name: "listQuestionShares",
  output: z.object({
    /** By question, from 0 to 1. Empty while it isn't over, and without the ones a handful answered. */
    shares: z.record(z.string(), z.number()),
  }),
  run: async ({ now, reach, schools }, { roundTestId, schoolId }) => {
    const round = await reach.testRounds.findFirst({
      columns: { lastDay: true },
      where: { givenAt: { isNotNull: true }, schoolId, tests: { id: roundTestId } },
    });

    const lastDay = round?.lastDay && toIsoDay(round.lastDay);

    if (!lastDay || !schools.every(({ timeZone }) => isWindowOver({ lastDay, now, timeZone }))) {
      return { shares: {} };
    }

    const tallies = await reach.resultTallies.findMany({
      columns: { aboutKey: true, asked: true, right: true, students: true },
      where: { about: "question", roundTestId, schoolId: { in: schools.map(({ id }) => id) } },
    });

    const add = (rows: typeof tallies, key: "asked" | "right" | "students") =>
      rows.reduce((sum, row) => sum + row[key], 0);

    return {
      shares: Object.fromEntries(
        [...Map.groupBy(tallies, ({ aboutKey }) => aboutKey)].flatMap(([questionId, rows]) =>
          add(rows, "students") < FEWEST_STUDENTS
            ? []
            : [[questionId, add(rows, "right") / add(rows, "asked")] as const],
        ),
      ),
    };
  },
});
