import { toQuery } from "./to-query";

/** A class, or one of its subjects. */
export function getClassPath(classId: string, subjectId?: string, gradeKey?: string | null) {
  return `/classes/${classId}${toQuery({ grade: gradeKey, subject: subjectId })}` as const;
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

/** The lesson that would teach a skill again, or practice on it while nobody has written one. */
export function getSkillPlanPath({ classId, ...needs }: SkillNeed & { classId: string }) {
  return `/classes/${classId}/plan/skill?${toSkillQuery(needs)}` as const;
}

/** Where somebody opened attendance, which its end goes back to. Today when it isn't said. */
export type RollFrom = "class" | "today";

const toFrom = (from: RollFrom) => (from === "class" ? from : null);

/** Today's, whatever day that is at the school. */
export function getAttendancePath(classId: string, from: RollFrom = "today") {
  return `/classes/${classId}/attendance${toQuery({ from: toFrom(from) })}` as const;
}

/** One day's, and one of its times when there are several. */
export function getRollPath({
  classId,
  day,
  from = "today",
  slot,
}: {
  classId: string;
  day: string;
  from?: RollFrom;
  slot?: number;
}) {
  return `/classes/${classId}/attendance${toQuery({ day, from: toFrom(from), slot })}` as const;
}

/** Every class of a school whose attendance is late today. */
export function getNotTakenPath(schoolId: string) {
  return `/today/not-taken?school=${schoolId}` as const;
}

/** Families of a school who asked for something, or whom nobody read yet. */
export function getFamiliesWaitingPath(schoolId: string) {
  return `/today/families?school=${schoolId}` as const;
}

/** Our own courses a class can have beside what it's taught. */
export function getClassCoursesPath(classId: string, gradeKey?: string) {
  return `/classes/${classId}/courses${toQuery({ grade: gradeKey })}` as const;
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
  return `/classes/${classId}/ask${toQuery({ skill: skillId, subject: subjectId })}` as const;
}

export type GiveTo = { dueOn?: string | null; personIds?: readonly string[] };

function toGiveQuery({ dueOn, personIds }: GiveTo) {
  return {
    day: dueOn === null ? "any" : dueOn,
    for: personIds?.length ? personIds.join(",") : undefined,
  };
}

/** Going through a lesson with the class, on its board. */
export function getShowLessonPath({
  classId,
  from,
  lessonId,
  to,
  subjectId,
}: {
  classId: string;
  /** Where it was picked, which its end goes back to: asking the class, giving it, what it was given, or its topic. Planning otherwise. */
  to?: GiveTo;
  from?: "asking" | "giving" | { givenId: string } | ForClass;
  lessonId: string;
  subjectId: string;
}) {
  const topic = typeof from === "object" && "itemId" in from ? from : null;

  return `/classes/${classId}/show/${lessonId}${toQuery({
    ...toGiveQuery(to ?? {}),
    ...(topic && {
      class: topic.subjectId,
      day: topic.day,
      grade: topic.gradeKey,
      slot: topic.slot,
    }),
    asking: from === "asking" ? 1 : null,
    given: typeof from === "object" && "givenId" in from ? from.givenId : null,
    giving: from === "giving" ? 1 : null,
    item: topic?.itemId,
    subject: subjectId,
  })}` as const;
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

/** A student's own, on their screen. */
export function getTestToTakePath(assignmentId: string) {
  return `/test/${assignmentId}` as const;
}

/** Adds a student to a school, starting in this class. */
export function getAddStudentPath(classId: string) {
  return `/people/add/student?class=${classId}` as const;
}

export function getStudentPath(personId: string) {
  return `/people/${personId}` as const;
}

/** Where the office writes that a student won't come, open already. */
export function getAwayPath(personId: string) {
  return `/people/${personId}/days?ask=away` as const;
}

export function getNewcomerPath(enrollmentId: string) {
  return `/joining/${enrollmentId}` as const;
}

/** What a class was given, and how it's going. */
export function getClassWorkPath(classId: string, subjectId?: string, gradeKey?: string | null) {
  return `/classes/${classId}/work${toQuery({ grade: gradeKey, subject: subjectId })}` as const;
}

/** How each child of a class writes, while they learn to. */
export function getClassStagesPath(classId: string) {
  return `/classes/${classId}/writing` as const;
}

export const GIVEN_KINDS = ["lesson", "practice", "test", "writing", "readAloud", "file"] as const;
export type GivenKind = (typeof GIVEN_KINDS)[number];

/** Where giving a class something starts: from nothing, or from one lesson or kind of work. */
export function getGivePath({
  classId,
  guess,
  lessonId,
  make,
  dueOn,
  personIds,
  skillId,
  subjectId,
  taskId,
  textId,
}: GiveTo & {
  classId: string;
  /** Which of the groups that are stuck, from 1. */
  guess?: number;
  lessonId?: string;
  /** One kind of work: a shelf to pick from, or something of the teacher's own. */
  make?: GivenKind;
  skillId?: string;
  subjectId?: string;
  /** Something of the library's to write. */
  taskId?: string;
  /** Something to read aloud. */
  textId?: string;
}) {
  const query = new URLSearchParams(
    Object.entries({
      ...toGiveQuery({ dueOn, personIds }),
      guess: guess?.toString(),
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

/** Giving what a class just had, once it's over. */
export function getHomeworkPath({ classId, subjectId }: { classId: string; subjectId: string }) {
  return `/classes/${classId}/give?subject=${subjectId}&after=class` as const;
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

export function getBoardPhotoPath({ name, sessionId }: { name: string; sessionId: string }) {
  return `/api/board-photos/${sessionId}/${name}` as const;
}

export function getWorkFilePath({ name, workId }: { name: string; workId: string }) {
  return `/api/work-files/${workId}/${name}` as const;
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

/** The week a day is in, or this one. */
export function getWeekPath(day?: string) {
  return `/week${toQuery({ day })}` as const;
}

type TermOfSubject = { classId: string; subjectId?: string; termKey?: string };

function toTermQuery({ subjectId, termKey }: Omit<TermOfSubject, "classId">) {
  return toQuery({ subject: subjectId, term: termKey });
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

/** The tests somebody gave, in any of their classes. */
export const OWN_TESTS_PATH = "/library/tests";

/** The questions there are, by grade and subject. */
export function getQuestionShelfPath({
  gradeKey,
  subjectKey,
}: { gradeKey?: string; subjectKey?: string } = {}) {
  return `/library/questions${toQuery({ grade: gradeKey, subject: subjectKey })}` as const;
}

export type ForClass = {
  /** Where they came from in the class's calendar. */
  day?: string;
  /** Null for the whole class. */
  gradeKey?: string | null;
  itemId: string;
  slot?: number;
  /** The class's subject it was opened for. */
  subjectId?: string | null;
};

function toClassQuery({ day, gradeKey, slot, subjectId }: Omit<ForClass, "itemId">) {
  return toQuery({ class: subjectId, day, grade: gradeKey, slot });
}

/** A topic, for one of the classes that follow it. "Use it with 7B" puts it on the time they came from. */
export function getItemPath({ itemId, ...at }: ForClass) {
  return `/library/${itemId}${toClassQuery(at)}` as const;
}

export type ItemPiece = "activity" | "lesson" | "questions" | "sheet";

/** One thing that's ready for an item, to look at before it's used. */
export function getPiecePath({
  day,
  gradeKey,
  isFromBank = false,
  itemId,
  piece,
  planId,
  slot,
  subjectId,
}: ForClass & {
  /** Opened from the bank of questions, where its way back goes. */
  isFromBank?: boolean;
  piece: ItemPiece;
  /** A version other than the newest, such as one in another language. */
  planId?: string;
}) {
  return `/library/${itemId}/${piece}${toQuery({ class: subjectId, day, from: isFromBank ? "bank" : undefined, grade: gradeKey, plan: planId, slot })}` as const;
}

/** A topic about to go on a class's calendar. It opens the topic, or only what it's called where a school has no library. */
export function getNewPlanPath({ itemId, ...at }: ForClass & { subjectId: string }) {
  return `/library/${itemId}/plan${toClassQuery(at)}` as const;
}

/** A class somebody planned. */
export function getPlanPath(planId: string) {
  return `/plans/${planId}` as const;
}

/** Giving a planned class, one step at a time. */
export function getTeachPath(planId: string) {
  return `/plans/${planId}/teach` as const;
}

export type PlanSubject = { gradeKey?: string | null; subjectId?: string };

/** What a class is going to be taught, in one of its subjects. */
export function getClassPlanPath(classId: string, { gradeKey, subjectId }: PlanSubject = {}) {
  return `/classes/${classId}/plan${toQuery({ grade: gradeKey, subject: subjectId })}` as const;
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
