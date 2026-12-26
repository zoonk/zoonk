import { type CertifiedFinish } from "./find-next-day";
import { type PlannedAssignment, type PlannedPerson, type PlannedWork } from "./planned";

export type Finish = CertifiedFinish & { version: number | null };

function toFinish({ doneOn, trainingVersion, validUntil }: PlannedWork): Finish[] {
  return doneOn
    ? [{ doneOn, isEndGiven: false, isOurs: true, validUntil, version: trainingVersion }]
    : [];
}

/** A class for another of the groups a law names doesn't answer it. One for nobody in particular does. */
function isForThem({ lawGroup }: PlannedAssignment, done: Pick<PlannedWork, "lawGroup">): boolean {
  return done.lawGroup === null || lawGroup === null || done.lawGroup === lawGroup;
}

/** A course done for any reason answers it; a practice, only since it was given. */
export function finishesOf(
  assignment: PlannedAssignment,
  { missed, person }: { missed: ReadonlyMap<string, number>; person: PlannedPerson },
): Finish[] {
  const { givenOn, id, kind, month, newsVersion, situationId, trainingId } = assignment;

  if (kind === "training") {
    const least = newsVersion ?? missed.get(trainingId ?? "") ?? 0;

    return [
      ...person.works
        .filter(
          (work) =>
            work.kind === "training" &&
            work.trainingId === trainingId &&
            isForThem(assignment, work),
        )
        .flatMap((work) => toFinish(work))
        // New words to sign, so what they signed before doesn't answer it.
        .filter(({ version }) => (version ?? 0) >= least),
      ...person.proofs
        .filter(
          (proof) =>
            proof.trainingId === trainingId &&
            isForThem(assignment, proof) &&
            (proof.version ?? least) >= least,
        )
        .map(({ doneOn, isEndGiven, isOurs, validUntil }) => ({
          doneOn,
          isEndGiven,
          isOurs,
          validUntil,
          version: null,
        })),
    ];
  }

  return person.works
    .filter((work) =>
      kind === "situation"
        ? work.situationId === situationId &&
          (work.assignmentId === id || (work.doneOn !== null && work.doneOn >= givenOn))
        : work.assignmentId === id || (month !== null && work.row?.rowId === month.rowId),
    )
    .flatMap((work) => toFinish(work));
}

/** Only whoever took an older version hears what changed, or signs the new words. Everybody else gets the new course. */
export function isNews(
  { newsVersion, trainingId }: PlannedAssignment,
  person: PlannedPerson,
): boolean {
  const took = [
    ...person.works
      .filter((work) => work.trainingId === trainingId && work.doneOn !== null)
      .map(({ trainingVersion }) => trainingVersion ?? 0),
    ...person.proofs.flatMap((proof) =>
      proof.trainingId === trainingId && proof.version !== undefined ? [proof.version] : [],
    ),
  ];

  return took.length > 0 && newsVersion !== null && Math.max(...took) < newsVersion;
}
