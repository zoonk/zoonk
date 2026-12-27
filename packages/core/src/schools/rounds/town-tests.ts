import "server-only";
import { z } from "zod";
import { defineSchoolTask } from "../phone/define-school-task";
import { getMyAreas, getMySchools } from "../schools/my-schools";
import { getRound, getRunningRounds } from "./get-round";
import { keyToCheckSchema } from "./keys-to-check";

const townTestsSchema = z.object({
  /** Tests with a question whose key a teacher says is wrong, until their office looks at it. */
  keysToCheck: z.array(keyToCheckSchema),
  /** Given and not over yet, the soonest to end first. */
  tests: z.array(
    z
      .object({
        /** Classes that finished it, of all that have it. */
        done: z.int(),
        firstDay: z.iso.date(),
        lastDay: z.iso.date(),
        of: z.int(),
        roundId: z.string(),
        title: z.string(),
        today: z.iso.date(),
      })
      .meta({ id: "TownTest" }),
  ),
});

export type TownTests = z.output<typeof townTestsSchema>;

/** What a town's schools are taking now, how far each test is, and what its office has to look at. */
export async function getTownTests(schoolId: string): Promise<TownTests> {
  const answer = await getRunningRounds(schoolId);
  const { running, today } = answer.status === "ready" ? answer.data : { running: [], today: "" };

  const pages = await Promise.all(
    running.map(async (one) => {
      const page = await getRound(one.id);
      return { ...one, page: page.status === "ready" ? page.data : null };
    }),
  );

  return {
    keysToCheck: pages.flatMap(({ page }) => page?.keysToCheck ?? []),
    tests: pages.map(({ id: roundId, page, ...one }) => ({
      ...one,
      done: page?.progress?.done ?? 0,
      of: page?.progress?.of ?? 0,
      roundId,
      today,
    })),
  };
}

/** The same on a phone, which shows every place somebody works at in one day. */
export const openTownTests = defineSchoolTask({
  input: z.strictObject({}),
  name: "openTownTests",
  output: townTestsSchema,
  run: async () => {
    const mine = await getMySchools();

    const towns = await Promise.all(
      (mine?.schools ?? [])
        .filter(({ kind }) => kind === "network")
        .map(async ({ id }) => {
          const { rounds } = await getMyAreas({ schoolId: id });
          return rounds ? getTownTests(id) : null;
        }),
    );

    const own = towns.flatMap((town) => town ?? []);

    return {
      data: {
        keysToCheck: own.flatMap(({ keysToCheck }) => keysToCheck),
        tests: own
          .flatMap(({ tests }) => tests)
          .toSorted((a, b) => a.lastDay.localeCompare(b.lastDay)),
      },
      status: "ready",
    };
  },
});
