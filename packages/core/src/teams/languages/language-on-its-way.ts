import { type TeamsEdition } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type CompanyDb } from "../access/company-db";

/** A language that isn't there in a day waits for somebody, and nobody waits for that: they get the main one. */
const WAIT_DAYS = 1;

const ALREADY_GIVEN = { editions: { some: { readyAt: { not: null } } }, state: "ready" } as const;

type OnItsWay = Pick<TeamsEdition, "language" | "trainingId">;

export async function findLanguagesOnTheirWay(
  db: Pick<CompanyDb, "teamsEdition">,
  { now, trainingIds }: { now: Date; trainingIds: readonly string[] },
): Promise<OnItsWay[]> {
  return trainingIds.length === 0
    ? []
    : db.teamsEdition.findMany({
        select: { language: true, trainingId: true },
        where: {
          createdAt: { gt: new Date(now.getTime() - WAIT_DAYS * MS_PER_DAY) },
          readyAt: null,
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
  db: Pick<CompanyDb, "teamsEdition">,
  trainingIds: readonly string[],
): Promise<Set<string>> {
  const waiting =
    trainingIds.length === 0
      ? []
      : await db.teamsEdition.findMany({
          select: { trainingId: true },
          where: {
            readyAt: null,
            training: { editions: { none: { readyAt: { not: null } } }, state: "ready" },
            trainingId: { in: [...trainingIds] },
          },
        });

  return new Set(waiting.map(({ trainingId }) => trainingId));
}

export async function hasLateLanguage(
  db: Pick<CompanyDb, "teamsEdition">,
  now: Date,
): Promise<boolean> {
  const late = await db.teamsEdition.count({
    where: {
      createdAt: {
        gt: new Date(now.getTime() - (WAIT_DAYS + 2) * MS_PER_DAY),
        lte: new Date(now.getTime() - WAIT_DAYS * MS_PER_DAY),
      },
      readyAt: null,
      training: ALREADY_GIVEN,
    },
  });

  return late > 0;
}
