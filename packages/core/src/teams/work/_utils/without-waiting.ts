import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SystemDb } from "../../access/system-db";
import { findLanguagesOnTheirWay, findNotReadyYet } from "../../languages/language-on-its-way";
import { holdLawCourses, readLawWait } from "../../writing/law-courses";
import { type WorkPlan } from "./plan-open";

/**
 * Whoever reads a language the course is still being written in gets it once it's there, instead of beginning
 * it in another one. So does everybody when none of it is there yet, as with a law's course its first company just gave.
 */
export async function withoutWaiting(
  db: SystemDb,
  {
    missing,
    now,
    organizationId,
    people,
    tx,
  }: {
    missing: WorkPlan["create"];
    now: Date;
    organizationId: string;
    people: readonly { id: string; language: string | null }[];
    tx: TransactionClient;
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

  const laws = await holdLawCourses(tx, { organizationId, trainingIds });

  const waits = new Map(
    [...(laws?.courseOf ?? [])].map(([trainingId, course]) => [trainingId, readLawWait(course)]),
  );

  const waited = new Set(languages.map(({ language, trainingId }) => `${trainingId}:${language}`));
  const reads = new Map(people.map(({ id, language }) => [id, language]));

  return missing.filter(({ kind, personId, trainingId }) => {
    const language = reads.get(personId) ?? "";
    const law = trainingId ? waits.get(trainingId) : undefined;

    return (
      kind !== "training" ||
      !(
        notReady.has(trainingId ?? "") ||
        waited.has(`${trainingId}:${language}`) ||
        law?.isReady === false ||
        law?.onTheirWay.has(language)
      )
    );
  });
}
