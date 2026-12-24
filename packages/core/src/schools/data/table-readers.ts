import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type RecordTable } from "./record-tables";

type Page = {
  orderBy: { id: "asc" };
  take: number;
  where: { id?: { gt: string }; schoolId: string };
};

export type RecordRow = Record<string, unknown> & { id: string };

/** Each table's own rows, whole. */
export const TABLE_READERS: Record<
  RecordTable,
  (db: SchoolsDb, page: Page) => Promise<RecordRow[]>
> = {
  absences: (db, page) => db.absence.findMany(page),
  assignments: (db, page) => db.assignment.findMany(page),
  attendance_marks: (db, page) => db.attendanceMark.findMany(page),
  attendance_rolls: (db, page) => db.attendanceRoll.findMany(page),
  class_sessions: (db, page) => db.classSession.findMany(page),
  class_subjects: (db, page) => db.classSubject.findMany(page),
  concerns: (db, page) => db.concern.findMany(page),
  contacts: (db, page) => db.contact.findMany(page),
  curriculum_frameworks: (db, page) => db.curriculumFramework.findMany(page),
  curriculum_item_lessons: (db, page) => db.curriculumItemLesson.findMany(page),
  curriculum_item_skills: (db, page) => db.curriculumItemSkill.findMany(page),
  curriculum_items: (db, page) => db.curriculumItem.findMany(page),
  enrollments: (db, page) => db.enrollment.findMany(page),
  guardians: (db, page) => db.guardian.findMany(page),
  mark_columns: (db, page) => db.markColumn.findMany(page),
  marks: (db, page) => db.mark.findMany(page),
  masteries: (db, page) => db.mastery.findMany(page),
  meeting_slots: (db, page) => db.meetingSlot.findMany(page),
  message_deliveries: (db, page) => db.messageDelivery.findMany(page),
  own_lessons: (db, page) => db.ownLesson.findMany(page),
  person_notes: (db, page) => db.personNote.findMany(page),
  reading_texts: (db, page) => db.readingText.findMany(page),
  record_holds: (db, page) => db.recordHold.findMany(page),
  school_classes: (db, page) => db.schoolClass.findMany(page),
  school_consents: (db, page) => db.schoolConsent.findMany(page),
  school_history: (db, page) => db.schoolHistory.findMany(page),
  school_join_asks: (db, page) => db.schoolJoinAsk.findMany(page),
  school_messages: (db, page) => db.schoolMessage.findMany(page),
  // A student's buddy and their choice to have lessons signed are shown to nobody else, the school included.
  school_people: (db, page) =>
    db.schoolPerson.findMany({
      ...page,
      omit: { buddyKind: true, buddyName: true, wantsSigning: true },
    }),
  school_roles: (db, page) => db.schoolRole.findMany(page),
  school_years: (db, page) => db.schoolYear.findMany(page),
  teaching_plans: (db, page) => db.teachingPlan.findMany(page),
  term_results: (db, page) => db.termResult.findMany(page),
  // Whose it is and how long it took. An open lesson's answers are its teacher's alone.
  training_lessons: (db, page) => db.trainingLesson.findMany({ ...page, omit: { place: true } }),
  work_answers: (db, page) => db.workAnswer.findMany(page),
  works: (db, page) => db.work.findMany(page),
  writing_tasks: (db, page) => db.writingTask.findMany(page),
};
