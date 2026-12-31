/**
 * Changes with the sentence a teacher alone agrees to, so what each agreed to stays known. Where everyone who studies is
 * a grown-up it doesn't speak of being 13, so it has a version of its own.
 */
export const ADMISSION_VERSIONS = {
  grownUps: "2026-12-31-grown-ups",
  students: "2026-12-31-students",
} as const;

export function getAdmissionVersion({ isForGrownUps }: { isForGrownUps: boolean }) {
  return isForGrownUps ? ADMISSION_VERSIONS.grownUps : ADMISSION_VERSIONS.students;
}
