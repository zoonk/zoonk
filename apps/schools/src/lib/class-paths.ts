import { toQuery } from "./to-query";

/** Everybody in a class, and who's stuck. */
export function getClassStudentsPath(classId: string) {
  return `/classes/${classId}/students` as const;
}

type AskedReport = { subjectId?: string | null; termKey?: string | null };

/** What a class did in a term, and what it knows of it. */
export function getClassReportPath(classId: string, { subjectId, termKey }: AskedReport = {}) {
  return `/classes/${classId}/report${toQuery({ subject: subjectId, term: termKey })}` as const;
}

/** Who stands where on one of its skills. */
export function getReportSkillPath(
  classId: string,
  { skillId, subjectId, termKey }: AskedReport & { skillId: string },
) {
  return `/classes/${classId}/report/skill${toQuery({
    skill: skillId,
    subject: subjectId,
    term: termKey,
  })}` as const;
}

/** A class's name, its grades, when it's at school and what its room has. */
export function getClassAboutPath(classId: string) {
  return `/classes/${classId}/edit/about` as const;
}

/** What a class learns, and who teaches it. */
export function getClassSubjectsPath(classId: string) {
  return `/classes/${classId}/subjects` as const;
}

/** Where a class gets one more of its school's subjects, a language or a course. */
export function getAddSubjectPath(classId: string) {
  return `/classes/${classId}/subjects/add` as const;
}

/** Everything a class is set up with, behind one door each. */
export function getClassSetupPath(classId: string) {
  return `/classes/${classId}/edit` as const;
}

/** When a class has each of its subjects, all of the week at once. */
export function getTimetablePath(classId: string) {
  return `/classes/${classId}/timetable` as const;
}

/** How a class's students sign in. */
export function getClassKeysPath(classId: string) {
  return `/classes/${classId}/keys` as const;
}

/** Each student's own number and pictures. */
export function getStudentKeysPath(classId: string) {
  return `${getClassKeysPath(classId)}/students` as const;
}
