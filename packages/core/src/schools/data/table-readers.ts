import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type RecordTable } from "./record-tables";

type Page = {
  limit: number;
  orderBy: { id: "asc" };
  where: { id?: { gt: string }; schoolId: string };
};

export type RecordRow = Record<string, unknown> & { id: string };

/** Each table's own rows, whole. */
export const TABLE_READERS: Record<
  RecordTable,
  (db: SchoolsDb, page: Page) => Promise<RecordRow[]>
> = {
  absences: (db, page) => db.query.absences.findMany(page),
  assignments: (db, page) => db.query.assignments.findMany(page),
  attendance_marks: (db, page) => db.query.attendanceMarks.findMany(page),
  attendance_rolls: (db, page) => db.query.attendanceRolls.findMany(page),
  class_sessions: (db, page) => db.query.classSessions.findMany(page),
  class_subjects: (db, page) => db.query.classSubjects.findMany(page),
  concerns: (db, page) => db.query.concerns.findMany(page),
  contacts: (db, page) => db.query.contacts.findMany(page),
  curriculum_frameworks: (db, page) => db.query.curriculumFrameworks.findMany(page),
  curriculum_item_lessons: (db, page) => db.query.curriculumItemLessons.findMany(page),
  curriculum_item_skills: (db, page) => db.query.curriculumItemSkills.findMany(page),
  curriculum_items: (db, page) => db.query.curriculumItems.findMany(page),
  enrollments: (db, page) => db.query.enrollments.findMany(page),
  guardians: (db, page) => db.query.guardians.findMany(page),
  mark_columns: (db, page) => db.query.markColumns.findMany(page),
  marks: (db, page) => db.query.marks.findMany(page),
  masteries: (db, page) => db.query.masteries.findMany(page),
  meeting_slots: (db, page) => db.query.meetingSlots.findMany(page),
  message_deliveries: (db, page) => db.query.messageDeliveries.findMany(page),
  own_lessons: (db, page) => db.query.ownLessons.findMany(page),
  person_notes: (db, page) => db.query.personNotes.findMany(page),
  reading_texts: (db, page) => db.query.readingTexts.findMany(page),
  record_holds: (db, page) => db.query.recordHolds.findMany(page),
  round_tests: (db, page) => db.query.roundTests.findMany(page),
  school_classes: (db, page) => db.query.schoolClasses.findMany(page),
  school_consents: (db, page) => db.query.schoolConsents.findMany(page),
  school_history: (db, page) => db.query.schoolHistories.findMany(page),
  school_join_asks: (db, page) => db.query.schoolJoinAsks.findMany(page),
  school_messages: (db, page) => db.query.schoolMessages.findMany(page),
  // A student's buddy and their choice to have lessons signed are shown to nobody else, the school included.
  school_people: (db, page) =>
    db.query.schoolPeople.findMany({
      ...page,
      columns: { buddyKind: false, buddyName: false, wantsSigning: false },
    }),
  school_roles: (db, page) => db.query.schoolRoles.findMany(page),
  school_years: (db, page) => db.query.schoolYears.findMany(page),
  student_courses: (db, page) => db.query.studentCourses.findMany(page),
  student_emails: (db, page) => db.query.studentEmails.findMany(page),
  student_words: (db, page) => db.query.studentWords.findMany(page),
  teaching_plans: (db, page) => db.query.teachingPlans.findMany(page),
  term_results: (db, page) => db.query.termResults.findMany(page),
  test_rounds: (db, page) => db.query.testRounds.findMany(page),
  // Whose it is and how long it took. An open lesson's answers are its teacher's alone.
  training_lessons: (db, page) =>
    db.query.trainingLessons.findMany({ ...page, columns: { place: false } }),
  work_answers: (db, page) => db.query.workAnswers.findMany(page),
  works: (db, page) => db.query.works.findMany(page),
  writing_tasks: (db, page) => db.query.writingTasks.findMany(page),
};
