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

type SkillNeed = { classSubjectId: string; personIds: readonly string[]; skillId: string };

function toSkillQuery({ classSubjectId, personIds, skillId }: SkillNeed): string {
  return new URLSearchParams({
    for: personIds.join(","),
    skill: skillId,
    subject: classSubjectId,
  }).toString();
}

/** Where practice for some of a class starts, with who it's for and what they need. */
export function getGivePracticePath({
  classId,
  classSubjectId,
  personIds,
  skillId,
}: SkillNeed & { classId: string }) {
  return `/classes/${classId}/give?${toSkillQuery({ classSubjectId, personIds, skillId })}` as const;
}

/** The class that would teach a skill again, or practice on it while nobody has written one. */
export function getSkillPlanPath({ classId, ...needs }: SkillNeed & { classId: string }) {
  return `/classes/${classId}/plan/skill?${toSkillQuery(needs)}` as const;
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

/** Every class of a school whose attendance is late today. */
export function getNotTakenPath(schoolId: string) {
  return `/today/not-taken?school=${schoolId}` as const;
}

/** Families of a school who asked for something, or whom nobody read yet. */
export function getFamiliesWaitingPath(schoolId: string) {
  return `/today/families?school=${schoolId}` as const;
}

/** The courses there are for each grade a school teaches. */
export const COURSES_PATH = "/library/courses";

/** How a class's students sign in. */
export function getClassKeysPath(classId: string) {
  return `/classes/${classId}/keys` as const;
}

/** A class's name, teachers, subjects and hours. */
export function getClassSetupPath(classId: string) {
  return `/classes/${classId}/edit` as const;
}

/** Asking the whole class at once, in one of its subjects and on one skill. */
export function getAskPath({
  classId,
  skillId,
  subjectId,
}: {
  classId: string;
  skillId?: string;
  subjectId?: string;
}) {
  const query = new URLSearchParams(
    Object.entries({ skill: skillId, subject: subjectId }).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );

  return `/classes/${classId}/ask${query.size > 0 ? `?${query.toString()}` : ""}` as const;
}

/** Going through a lesson with the class, on its board. */
export function getShowLessonPath({
  classId,
  lessonId,
  subjectId,
}: {
  classId: string;
  lessonId: string;
  subjectId: string;
}) {
  return `/classes/${classId}/show/${lessonId}?subject=${subjectId}` as const;
}

/** A test given to be answered with cards, asked now. */
export function getAskTestPath({
  assignmentId,
  classId,
}: {
  assignmentId: string;
  classId: string;
}) {
  return `/classes/${classId}/ask?test=${assignmentId}` as const;
}

/** A test, from its first draft to what the class answered. */
export function getTestPath(assignmentId: string) {
  return `/tests/${assignmentId}` as const;
}

/** Reading a pile of tests with the phone's camera. */
export function getScanPath(assignmentId: string) {
  return `/tests/${assignmentId}/scan` as const;
}

/** A student's own, on their screen. */
export function getTestToTakePath(assignmentId: string) {
  return `/test/${assignmentId}` as const;
}

export function getStudentPath(personId: string) {
  return `/people/${personId}` as const;
}

/** Where the office writes that a student won't come, open already. */
export function getAwayPath(personId: string) {
  return `/people/${personId}?away=1` as const;
}

export function getNewcomerPath(enrollmentId: string) {
  return `/joining/${enrollmentId}` as const;
}

/** What a class was given, and how it's going. */
export function getClassWorkPath(classId: string) {
  return `/classes/${classId}/work` as const;
}

/** Where giving a class something starts: from nothing, or from one lesson or kind of work. */
export function getGivePath({
  classId,
  lessonId,
  make,
  skillId,
  subjectId,
  taskId,
  textId,
}: {
  classId: string;
  lessonId?: string;
  make?: "file" | "readAloud" | "writing";
  skillId?: string;
  subjectId?: string;
  /** Something of the library's to write. */
  taskId?: string;
  /** Something to read aloud. */
  textId?: string;
}) {
  const query = new URLSearchParams(
    Object.entries({
      lesson: lessonId,
      make,
      skill: skillId,
      subject: subjectId,
      task: taskId,
      text: textId,
    }).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );

  return `/classes/${classId}/give${query.size > 0 ? `?${query.toString()}` : ""}` as const;
}

/** One thing a class was given. */
export function getGivenPath(assignmentId: string) {
  return `/given/${assignmentId}` as const;
}

/** What only a teacher can read of it, one at a time, or what one student handed in. */
export function getCheckPath(assignmentId: string, personId?: string) {
  return `/given/${assignmentId}/check${personId ? (`?for=${personId}` as const) : ""}` as const;
}

/** A student's own page of something they hand in, or that their teacher wrote back about. */
export function getOwnWorkPath(assignmentId: string) {
  return `/work/${assignmentId}` as const;
}

export function getPracticePath(assignmentId: string) {
  return `/practice/${assignmentId}` as const;
}

/** A text a student reads aloud. */
export function getReadPath(assignmentId: string) {
  return `/read/${assignmentId}` as const;
}

export function getLessonPath(assignmentId: string) {
  return `/lesson/${assignmentId}` as const;
}

export function getSubjectPath(classSubjectId: string) {
  return `/subjects/${classSubjectId}` as const;
}

export function getBoardPhotoPath({ name, sessionId }: { name: string; sessionId: string }) {
  return `/api/board-photos/${sessionId}/${name}` as const;
}

export function getWorkFilePath({ name, workId }: { name: string; workId: string }) {
  return `/api/work-files/${workId}/${name}` as const;
}

function toQuery(values: Partial<Record<string, number | string | null>>) {
  const query = new URLSearchParams(
    Object.entries(values).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])),
  );

  return query.size > 0 ? (`?${query.toString()}` as const) : ("" as const);
}

/** One official item, for one of the classes that follow it. */
export function getItemPath({
  itemId,
  subjectId,
}: {
  itemId: string;
  /** The class's subject it was opened for. */
  subjectId?: string | null;
}) {
  return `/library/${itemId}${toQuery({ class: subjectId })}` as const;
}

export type ItemPiece = "activity" | "check" | "sheet" | "writing";

/** One thing that's ready for an item, to look at before it's used. */
export function getPiecePath({
  itemId,
  piece,
  planId,
  subjectId,
}: {
  itemId: string;
  piece: ItemPiece;
  /** A version other than the newest, such as one in another language. */
  planId?: string;
  subjectId?: string | null;
}) {
  return `/library/${itemId}/${piece}${toQuery({ class: subjectId, plan: planId })}` as const;
}

/** An item about to be planned for a class, on a day or on its next free one. */
export function getNewPlanPath({
  again,
  day,
  gradeKey,
  itemId,
  slot,
  subjectId,
}: {
  /** The class did it before, so its page offers another activity. */
  again?: boolean;
  day?: string;
  gradeKey?: string | null;
  itemId: string;
  slot?: number;
  subjectId: string;
}) {
  return `/library/${itemId}/plan${toQuery({ again: again ? 1 : null, class: subjectId, day, grade: gradeKey, slot })}` as const;
}

/** A class somebody planned. */
export function getPlanPath(planId: string) {
  return `/plans/${planId}` as const;
}

/** Giving a planned class, one step at a time. */
export function getTeachPath(planId: string) {
  return `/plans/${planId}/teach` as const;
}

/** Asking the whole class the quick check of its plan. */
export function getAskPlanPath({
  classId,
  planId,
  subjectId,
}: {
  classId: string;
  planId: string;
  subjectId: string;
}) {
  return `/classes/${classId}/ask${toQuery({ plan: planId, subject: subjectId })}` as const;
}

export function getClassPlanPath(classId: string) {
  return `/classes/${classId}/plan` as const;
}

/** The week a day is in, or this one. */
export function getWeekPath(day?: string) {
  return `/week${toQuery({ day })}` as const;
}

/** A lesson of a course for teachers. */
export function getTrainingLessonPath({
  courseId,
  lessonId,
}: {
  courseId: string;
  lessonId: string;
}) {
  return `/library/training/${courseId}/${lessonId}` as const;
}

export function getLibraryPath(find?: string) {
  return `/library${toQuery({ find })}` as const;
}

/** One child, as their family sees them. */
export function getChildPath(personId: string) {
  return `/children/${personId}` as const;
}

/** How a child is doing, once a term's marks were shared with their family. */
export function getReportPath(personId: string) {
  return `${getChildPath(personId)}/report` as const;
}

/** A talk, by a copy of its first message. */
export function getTalkPath(deliveryId: string) {
  return `/messages/${deliveryId}` as const;
}

/** A message to many: how far it got and what each family said. */
export function getSentMessagePath(deliveryId: string) {
  return `/messages/sent/${deliveryId}` as const;
}

/** Writing to a class's families, or to one. */
export function getNewMessagePath({ classId, personId }: { classId: string; personId?: string }) {
  return `/messages/new?class=${classId}${personId ? (`&for=${personId}` as const) : ""}` as const;
}

/** What a family sent with an answer, or a recording that came with their words. */
export function getAnswerFilePath(
  deliveryId: string,
  /** A paper's own name, or a place in the story of an absence. */
  which: string,
) {
  return `/api/message-files/${deliveryId}/${which}` as const;
}

type TermOfSubject = { classId: string; subjectId?: string; termKey?: string };

function toTermQuery({ subjectId, termKey }: Omit<TermOfSubject, "classId">): string {
  const query = new URLSearchParams(
    Object.entries({ subject: subjectId, term: termKey }).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );

  return query.size > 0 ? `?${query.toString()}` : "";
}

/** A class's marks in one of its subjects. */
export function getGradesPath({ classId, ...of }: TermOfSubject) {
  return `/classes/${classId}/grades${toTermQuery(of)}` as const;
}

/** What a teacher writes about each student for a term's report. */
export function getReportsPath({ classId, ...of }: TermOfSubject) {
  return `/classes/${classId}/reports${toTermQuery(of)}` as const;
}

/** A class's report cards, as they print, from its first student's or from one's. */
export function getPapersPath(classId: string, personId?: string) {
  return `/classes/${classId}/papers${toQuery({ for: personId })}` as const;
}

/** A class's diary, as it prints: a term or the year, one subject or all of them. */
export function getDiaryPath({ classId, ...of }: TermOfSubject) {
  return `/classes/${classId}/diary${toTermQuery(of)}` as const;
}

export function getCouncilPath(classId: string) {
  return `/classes/${classId}/council` as const;
}

/** A student's own test with its explanations, once its results are out. */
export function getOwnTestPath(assignmentId: string) {
  return `/my-marks/${assignmentId}` as const;
}

/** A student's own certificate, as the school prints it. */
export function getStudentCertificatePath({ code, personId }: { code: string; personId: string }) {
  return `/certificates/${personId}/${code}` as const;
}
