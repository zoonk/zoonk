export function getClassPath(classId: string) {
  return `/classes/${classId}` as const;
}

/** The class page for one of the subjects someone teaches there. */
export function getClassSubjectPath({
  classId,
  subjectId,
}: {
  classId: string;
  subjectId: string;
}) {
  return `/classes/${classId}?subject=${subjectId}` as const;
}

/** Where practice for some of a class starts, with who it's for and what they need. */
export function getGivePracticePath({
  classId,
  classSubjectId,
  personIds,
  skillId,
}: {
  classId: string;
  classSubjectId: string;
  personIds: readonly string[];
  skillId: string;
}) {
  const query = new URLSearchParams({
    for: personIds.join(","),
    skill: skillId,
    subject: classSubjectId,
  });

  return `/classes/${classId}/give?${query.toString()}` as const;
}

/** Today's, whatever day that is at the school. */
export function getAttendancePath(classId: string) {
  return `/classes/${classId}/attendance` as const;
}

/** One day's, and one of its times when there are several. */
export function getRollPath({
  classId,
  day,
  slot,
}: {
  classId: string;
  day: string;
  slot?: number;
}) {
  return `/classes/${classId}/attendance?day=${day}${slot ? `&slot=${slot}` : ""}` as const;
}

/** How a class's students sign in. */
export function getClassKeysPath(classId: string) {
  return `/classes/${classId}/keys` as const;
}

export function getStudentPath(personId: string) {
  return `/people/${personId}` as const;
}

export function getNewcomerPath(enrollmentId: string) {
  return `/joining/${enrollmentId}` as const;
}
