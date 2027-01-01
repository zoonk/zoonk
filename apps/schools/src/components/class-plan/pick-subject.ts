import { type PlanList } from "@zoonk/core/schools/teaching/get-plan-list";

export type PlanTrack = PlanList["year"][number]["track"];

/** One subject of a class, and one grade of it where the class has several. */
export function isSameTrack(
  a: Pick<PlanTrack, "classSubjectId" | "gradeKey">,
  b: Pick<PlanTrack, "classSubjectId" | "gradeKey">,
): boolean {
  return a.classSubjectId === b.classSubjectId && a.gradeKey === b.gradeKey;
}

/** Every subject a plan can be for, those with a curriculum first. */
export function listPlanTracks({ uncharted, year }: Pick<PlanList, "uncharted" | "year">) {
  return [...year.map(({ track }) => track), ...uncharted];
}

/** The one in the address, or the one whose next class comes first. */
export function pickTrack({
  gradeKey,
  plans,
  subjectId,
}: {
  gradeKey: string | null;
  plans: Pick<PlanList, "free" | "uncharted" | "year">;
  subjectId: string | undefined;
}): PlanTrack | null {
  const tracks = listPlanTracks(plans);

  const asked = tracks.find(
    (track) =>
      track.classSubjectId === subjectId && (gradeKey === null || track.gradeKey === gradeKey),
  );

  return asked ?? plans.free[0]?.track ?? tracks[0] ?? null;
}

export function planSubject(track: PlanTrack | null, subjectId?: string) {
  return {
    gradeKey: track?.isOneOfSeveral ? track.gradeKey : null,
    subjectId: track?.classSubjectId ?? subjectId,
  };
}
