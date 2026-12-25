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

/** When what people read in each last changed: written, corrected by hand or published by a yes. */
export async function readChangedAt(
  db: TransactionClient,
  { asOf, lessonIds }: Dated,
): Promise<Map<string, Date>> {
  const written = await readWrittenAt(db, lessonIds);

  return new Map(
    written.map(([id, writtenAt]) => {
      const since = new Date(asOf[id] ?? 0);
      return [id, since > writtenAt ? since : writtenAt];
    }),
  );
}

/** When whoever wrote each read the lessons it's from: they could change before it was written. */
export async function readAsOf(
  db: TransactionClient,
  { asOf, lessonIds }: Dated,
): Promise<Map<string, Date>> {
  const written = await readWrittenAt(db, lessonIds);
  return new Map(written.map(([id, writtenAt]) => [id, asOf[id] ? new Date(asOf[id]) : writtenAt]));
}
