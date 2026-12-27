import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { getTownResults } from "../results/get-results";
import { getTownSchoolTests, getTownTests, townTestsSchema } from "../rounds/town-tests";
import { getMyAreas, getMySchools } from "../schools/my-schools";
import { getTrainingHours } from "../training/get-training";
import { getTownSchool, getTownSchools, townSchoolsSchema } from "./get-town";
import { oneSchoolSchema } from "./see-town-school";

async function openTownOf(townId: string) {
  const { classes, rounds } = await getMyAreas({ schoolId: townId });

  const [schools, tests] = await Promise.all([
    classes ? getTownSchools(townId) : null,
    rounds ? getTownTests(townId) : null,
  ]);

  return { schools: schools?.status === "ready" ? schools.data.schools : [], tests };
}

/** A town's schools today and the tests they're taking, on a phone, which shows every place somebody works at in one day. */
export const openTown = defineSchoolTask({
  input: z.strictObject({}),
  name: "openTown",
  output: townSchoolsSchema.extend(townTestsSchema.shape),
  run: async () => {
    const mine = await getMySchools();
    const towns = (mine?.schools ?? []).filter(({ kind }) => kind === "network");
    const own = await Promise.all(towns.map(({ id }) => openTownOf(id)));

    return {
      data: {
        asOf: new Date().toISOString(),
        keysToCheck: own.flatMap(({ tests }) => tests?.keysToCheck ?? []),
        schools: own.flatMap(({ schools }) => schools),
        tests: own
          .flatMap(({ tests }) => tests?.tests ?? [])
          .toSorted((a, b) => a.lastDay.localeCompare(b.lastDay)),
      },
      status: "ready",
    };
  },
});

/** One school of a town on a phone, whose results are the web's to draw. */
export const openTownSchool = defineSchoolTask({
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "openTownSchool",
  output: oneSchoolSchema.extend({
    /** There's something to open, and they may. */
    hasResults: z.boolean(),
    tests: townTestsSchema.shape.tests,
    /** How long its teachers learned in the last year. Null for whoever may not see it. */
    trainingMinutes: z.int().nullable(),
  }),
  run: async ({ schoolId }) => {
    const answer = await getTownSchool(schoolId);

    if (answer.status !== "ready") {
      return toTaskAnswer(answer);
    }

    const { school, townId } = answer.data;

    const [results, tests, training] = await Promise.all([
      getTownResults({ insideId: schoolId, schoolId: townId, source: null }),
      getTownSchoolTests({ insideId: schoolId, townId }),
      getTrainingHours({ schoolId }),
    ]);

    const hours = training.status === "ready" ? training.data.schools : [];

    return {
      data: {
        ...school,
        hasResults: results.status === "ready" && results.data.cells.length > 0,
        tests,
        trainingMinutes: hours.find(({ id }) => id === schoolId)?.minutes ?? null,
      },
      status: "ready",
    };
  },
});
