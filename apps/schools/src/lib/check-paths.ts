/** Reading a pile of tests with the phone's camera. */
export function getScanPath(assignmentId: string) {
  return `/tests/${assignmentId}/scan` as const;
}

/** Where their teacher goes through the pages, one child after another. */
export function getStageCheckPath(classId: string) {
  return `/classes/${classId}/writing/check` as const;
}

/** A class's texts by each thing they were read for. */
export function getGivenPointsPath(assignmentId: string) {
  return `/given/${assignmentId}/points` as const;
}

/** What each student got in a test. */
export function getTestStudentsPath(assignmentId: string) {
  return `/tests/${assignmentId}/students` as const;
}

export function getTestQuestionsPath(assignmentId: string) {
  return `/tests/${assignmentId}/questions` as const;
}

export function getTestSkillsPath(assignmentId: string) {
  return `/tests/${assignmentId}/skills` as const;
}
