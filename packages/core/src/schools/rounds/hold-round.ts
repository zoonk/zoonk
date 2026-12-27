import "server-only";
import { type TestRound, asc, eq, foundRow, sql, tables } from "@zoonk/db";
import { type JsonValue } from "@zoonk/utils/json";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { hurrySchoolWorks } from "../due/school-due";
import { type ReadRoundTest, parseRoundTest } from "./round-rules";

/** Held until the change is saved, so two people changing it take turns. */
export async function holdRound(db: SchoolsDb, roundId: string): Promise<TestRound> {
  await db.execute(sql`SELECT id FROM test_rounds WHERE id = ${roundId}::uuid FOR UPDATE`);
  return foundRow(await db.query.testRounds.findFirst({ where: { id: roundId } }));
}

/** One no class has yet. After that its questions never change, but for a key that was wrong. */
export async function holdDraftRound(db: SchoolsDb, roundId: string): Promise<TestRound> {
  const round = await holdRound(db, roundId);
  return round.givenAt ? refuse("given") : round;
}

export async function readRoundTests(
  db: Pick<SchoolsDb, "query">,
  roundId: string,
): Promise<ReadRoundTest[]> {
  const rows = await db.query.roundTests.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { roundId },
  });

  return rows.map((row) => parseRoundTest(row));
}

/** One of its tests, with its round, for a page that only shows it. */
export async function readRoundTest(db: SchoolsDb, roundTestId: string) {
  const { round, ...row } = foundRow(
    await db.query.roundTests.findFirst({ where: { id: roundTestId }, with: { round: true } }),
  );

  return { round, test: parseRoundTest(row) };
}

/** One of its tests, with the round held. */
export async function holdRoundTest(db: SchoolsDb, roundTestId: string) {
  const { roundId } = foundRow(
    await db.query.roundTests.findFirst({ columns: { roundId: true }, where: { id: roundTestId } }),
  );

  const round = await holdRound(db, roundId);
  const row = await db.query.roundTests.findFirst({ where: { id: roundTestId } });
  return { round, test: parseRoundTest(foundRow(row)) };
}

export async function saveRoundTest(
  db: SchoolsDb,
  { id, ...changed }: { content?: JsonValue; id: string; rules?: JsonValue },
): Promise<void> {
  foundRow(
    await db
      .update(tables.roundTests)
      .set(changed)
      .where(eq(tables.roundTests.id, id))
      .returning({ id: tables.roundTests.id }),
  );
}

/**
 * Something every class's copy has to follow. It's owed with the change itself, by the round's own office, whose
 * job hands it on to each school.
 */
export async function moveRoundOn(
  db: SchoolsDb,
  {
    now,
    round,
    ...changed
  }: Partial<Pick<TestRound, "givenAt" | "lastDay">> & {
    now: Date;
    round: Pick<TestRound, "id" | "revision">;
  },
): Promise<void> {
  foundRow(
    await db
      .update(tables.testRounds)
      .set({ ...changed, revision: round.revision + 1 })
      .where(eq(tables.testRounds.id, round.id))
      .returning({ id: tables.testRounds.id }),
  );

  await hurrySchoolWorks(db, { dueAt: now, kind: "followRound", rowIds: [round.id] });
}
