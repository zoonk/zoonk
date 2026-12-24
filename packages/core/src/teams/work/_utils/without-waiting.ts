import "server-only";
import { type SystemDb } from "../../access/system-db";
import { findLanguagesOnTheirWay } from "../../languages/language-on-its-way";
import { type WorkPlan } from "./plan-works";

/**
 * Without the courses still being written in the language somebody reads. They get theirs once it's there, instead
 * of beginning it in another one.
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
  const languages = await findLanguagesOnTheirWay(db, {
    now,
    trainingIds: [
      ...new Set(
        missing.flatMap(({ kind, trainingId }) =>
          kind === "training" && trainingId ? [trainingId] : [],
        ),
      ),
    ],
  });

  const waited = new Set(languages.map(({ language, trainingId }) => `${trainingId}:${language}`));
  const reads = new Map(people.map(({ id, language }) => [id, language]));

  return missing.filter(
    ({ kind, personId, trainingId }) =>
      kind !== "training" || !waited.has(`${trainingId}:${reads.get(personId)}`),
  );
}
