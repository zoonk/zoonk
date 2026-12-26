import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type OwnDb } from "../../access/own-db";
import { findMissed } from "./missed-questions";

const REMEMBERED_DAYS = 45;

export async function readTimeZone(db: OwnDb): Promise<string> {
  const [person, company] = await Promise.all([
    db.query.teamsPeople.findFirst(),
    db.query.teamsCompanies.findFirst(),
  ]);

  return person?.timeZone ?? company?.timeZone ?? "UTC";
}

export async function readReturns(
  db: OwnDb,
  { now, timeZone }: { now: Date; timeZone: string },
): Promise<ReturnType<typeof findMissed>> {
  const answers = await db.query.teamsOwnAnswers.findMany({
    orderBy: { createdAt: "asc" },
    where: { createdAt: { gte: new Date(now.getTime() - REMEMBERED_DAYS * MS_PER_DAY) } },
  });

  return findMissed(answers, { now, timeZone });
}
