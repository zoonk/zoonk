import { type Filter, matching, tables, type TeamsEdition } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type CompanyDb } from "../access/company-db";

/** A language that isn't there in a day waits for somebody, and nobody waits for that: they get the main one. */
const WAIT_DAYS = 1;

const ALREADY_GIVEN = {
  editions: { readyAt: { isNotNull: true } },
  state: "ready",
} satisfies Filter<"teamsTrainings">;

type OnItsWay = Pick<TeamsEdition, "language" | "trainingId">;

export async function findLanguagesOnTheirWay(
  db: Pick<CompanyDb, "teamsEdition">,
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

export async function hasLateLanguage(
  db: Pick<CompanyDb, "teamsEdition">,
  now: Date,
): Promise<boolean> {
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
