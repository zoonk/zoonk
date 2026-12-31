/** Every child of a school who's away and nobody knows why. */
export function getAbsencesPath(schoolId: string) {
  return `/absences?school=${schoolId}` as const;
}

/** One of them, with whom to call. */
export function getAbsencePath({ absenceId, schoolId }: { absenceId: string; schoolId: string }) {
  return `/absences/${absenceId}?school=${schoolId}` as const;
}

/** What everybody did about one of them today. */
export function getAbsenceStoryPath({
  absenceId,
  schoolId,
}: {
  absenceId: string;
  schoolId: string;
}) {
  return `/absences/${absenceId}/story?school=${schoolId}` as const;
}
