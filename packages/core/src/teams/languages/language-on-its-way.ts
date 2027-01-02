import { type Filter, type TeamsEdition, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { matching } from "../access/matching";
import { type Counts, type Reads } from "../access/open-door";

/** A language that isn't there in a day waits for somebody, and nobody waits for that: they get the main one. */
const WAIT_DAYS = 1;

const ALREADY_GIVEN = {
  editions: { readyAt: { isNotNull: true } },
  state: "ready",
} satisfies Filter<"teamsTrainings">;

type OnItsWay = Pick<TeamsEdition, "language" | "trainingId">;

export async function findLanguagesOnTheirWay(
  db: Reads<"teamsEditions">,
  { now, trainingIds }: { now: Date; trainingIds: readonly string[] },
): Promise<OnItsWay[]> {
  return trainingIds.length === 0
    ? []
    : db.query.teamsEditions.findMany({
        columns: { language: true, trainingId: true },
        where: {
          createdAt: { gt: new Date(now.getTime() - WAIT_DAYS * MS_PER_DAY) },
          readyAt: { isNull: true },
          training: ALREADY_GIVEN,
          trainingId: { in: [...trainingIds] },
        },
      });
}

/**
 * Given while its first lessons are written, which only one of Zoonk's courses can be. Whatever somebody reads, there's
 * nothing to begin yet, so they get it once it's there.
 */
export async function findNotReadyYet(
  db: Reads<"teamsEditions">,
  trainingIds: readonly string[],
): Promise<Set<string>> {
  const waiting =
    trainingIds.length === 0
      ? []
      : await db.query.teamsEditions.findMany({
          columns: { trainingId: true },
          where: {
            readyAt: { isNull: true },
            training: { NOT: { editions: { readyAt: { isNotNull: true } } }, state: "ready" },
            trainingId: { in: [...trainingIds] },
          },
        });

  return new Set(waiting.map(({ trainingId }) => trainingId));
}

export async function hasLateLanguage(db: Counts<"teamsEditions">, now: Date): Promise<boolean> {
  const late = await db.$count(
    tables.teamsEditions,
    matching.teamsEditions({
      createdAt: {
        gt: new Date(now.getTime() - (WAIT_DAYS + 2) * MS_PER_DAY),
        lte: new Date(now.getTime() - WAIT_DAYS * MS_PER_DAY),
      },
      readyAt: { isNull: true },
      training: ALREADY_GIVEN,
    }),
  );

  return late > 0;
}
