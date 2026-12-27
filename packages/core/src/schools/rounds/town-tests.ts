import "server-only";
import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { getRound, getRunningRounds } from "./get-round";
import { keyToCheckSchema } from "./keys-to-check";

const townTestSchema = z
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
  .meta({ id: "TownTest" });

export const townTestsSchema = z.object({
  /** Tests with a question whose key a teacher says is wrong, until their office looks at it. */
  keysToCheck: z.array(keyToCheckSchema),
  /** Given and not over yet, the soonest to end first. */
  tests: z.array(townTestSchema),
});

export type TownTests = z.output<typeof townTestsSchema>;

/** The tests a town's schools are taking now, each with its page. */
async function listRunning(townId: string) {
  const answer = await getRunningRounds(townId);
  const { running, today } = answer.status === "ready" ? answer.data : { running: [], today: "" };

  return Promise.all(
    running.map(async ({ id: roundId, ...one }) => {
      const page = await getRound(roundId);
      return { page: page.status === "ready" ? page.data : null, test: { ...one, roundId, today } };
    }),
  );
}

/** What a town's schools are taking now, how far each test is, and what its office has to look at. */
export async function getTownTests(schoolId: string): Promise<TownTests> {
  const running = await listRunning(schoolId);

  return {
    keysToCheck: running.flatMap(({ page }) => page?.keysToCheck ?? []),
    tests: running.map(({ page, test }) => ({
      ...test,
      done: page?.progress?.done ?? 0,
      of: page?.progress?.of ?? 0,
    })),
  };
}

/** The same tests in one of its schools, counted in that school's own classes. */
export async function getTownSchoolTests({
  insideId,
  townId,
}: {
  insideId: string;
  townId: string;
}): Promise<TownTests["tests"]> {
  const running = await listRunning(townId);

  return running.flatMap(({ page, test }) => {
    const own = page?.progress?.rows.find(({ id }) => id === insideId);
    return own ? [{ ...test, done: own.done, of: own.of }] : [];
  });
}

/** While most of its days are still to come, a test nobody gave yet is only a test that's coming. */
function isHalfOver({
  firstDay,
  lastDay,
  today,
}: Pick<TownTests["tests"][number], "firstDay" | "lastDay" | "today">): boolean {
  const days = daysBetweenIsoDays({ from: firstDay, to: lastDay });
  return today >= addIsoDays({ day: firstDay, days: Math.ceil(days / 2) });
}

/** Of each school that gave its classes none of a test whose days are going by, that test's title. */
export async function findTestsNotGiven(townId: string): Promise<Map<string, string>> {
  const running = await listRunning(townId);

  return new Map(
    running
      .toReversed()
      .flatMap(({ page, test }) =>
        isHalfOver(test)
          ? (page?.progress?.rows ?? []).flatMap(({ given, id }) =>
              given === 0 ? [[id, test.title] as const] : [],
            )
          : [],
      ),
  );
}
