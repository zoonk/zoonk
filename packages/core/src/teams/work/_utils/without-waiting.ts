import "server-only";
import { type SystemDb } from "../../access/system-db";
import { findLanguagesOnTheirWay, findNotReadyYet } from "../../languages/language-on-its-way";
import { type WorkPlan } from "./plan-works";

/**
 * Whoever reads a language the course is still being written in gets it once it's there, instead of beginning
 * it in another one. So does everybody when none of it is there yet.
 */
export async function withoutWaiting(
  db: SystemDb,
  {
    missing,
    now,
    people,
  }: {
    missing: WorkPlan["create"];
    now: Date;
    people: readonly { id: string; language: string | null }[];
  },
): Promise<WorkPlan["create"]> {
  const trainingIds = [
    ...new Set(
      missing.flatMap(({ kind, trainingId }) =>
        kind === "training" && trainingId ? [trainingId] : [],
      ),
    ),
  ];

  const [languages, notReady] = await Promise.all([
    findLanguagesOnTheirWay(db, { now, trainingIds }),
    findNotReadyYet(db, trainingIds),
  ]);

  const waited = new Set(languages.map(({ language, trainingId }) => `${trainingId}:${language}`));
  const reads = new Map(people.map(({ id, language }) => [id, language]));

  return missing.filter(
    ({ kind, personId, trainingId }) =>
      kind !== "training" ||
      !(notReady.has(trainingId ?? "") || waited.has(`${trainingId}:${reads.get(personId)}`)),
  );
}
