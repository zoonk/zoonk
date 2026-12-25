import "server-only";
import { type TransactionClient, matching, max, tables } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type Brief } from "../trainings/brief";

type Dated = Pick<Brief, "asOf"> & { lessonIds: readonly string[] };

async function readWrittenAt(
  db: TransactionClient,
  lessonIds: readonly string[],
): Promise<[id: string, writtenAt: Date][]> {
  const steps = await db
    .select({ lessonId: tables.steps.lessonId, writtenAt: max(tables.steps.createdAt) })
    .from(tables.steps)
    .where(matching.steps({ lessonId: { in: [...lessonIds] }, ...CURRENT_STEPS }))
    .groupBy(tables.steps.lessonId);

  return steps.flatMap(({ lessonId, writtenAt }) => (writtenAt ? [[lessonId, writtenAt]] : []));
}

async function mapWritten(
  db: TransactionClient,
  { asOf, lessonIds }: Dated,
  toDate: (writtenAt: Date, asOf: Date | null) => Date,
): Promise<Map<string, Date>> {
  const written = await readWrittenAt(db, lessonIds);

  return new Map(
    written.map(([id, writtenAt]) => [id, toDate(writtenAt, asOf[id] ? new Date(asOf[id]) : null)]),
  );
}

/** When what people read in each last changed: written, corrected by hand or published by a yes. */
export async function readChangedAt(
  db: TransactionClient,
  dated: Dated,
): Promise<Map<string, Date>> {
  return mapWritten(db, dated, (writtenAt, asOf) => (asOf && asOf > writtenAt ? asOf : writtenAt));
}

/** When whoever wrote each read the lessons it's from: they could change before it was written. */
export async function readAsOf(db: TransactionClient, dated: Dated): Promise<Map<string, Date>> {
  return mapWritten(db, dated, (writtenAt, asOf) => asOf ?? writtenAt);
}
