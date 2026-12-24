import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type Brief } from "../trainings/brief";

type Dated = Pick<Brief, "asOf"> & { lessonIds: readonly string[] };

async function readWrittenAt(
  db: TransactionClient,
  lessonIds: readonly string[],
): Promise<[id: string, writtenAt: Date][]> {
  const steps = await db.step.groupBy({
    _max: { createdAt: true },
    by: ["lessonId"],
    where: { lessonId: { in: [...lessonIds] }, ...CURRENT_STEPS },
  });

  return steps.flatMap(({ _max: { createdAt }, lessonId }) =>
    createdAt ? [[lessonId, createdAt]] : [],
  );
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
