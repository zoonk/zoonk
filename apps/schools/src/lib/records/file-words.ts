import "server-only";
import { type ColumnType } from "@zoonk/core/schools/data/describe-tables";
import { type RecordFile } from "@zoonk/core/schools/data/record-tables";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

/** People, and what's said about them or to them. */
async function getPeopleFiles(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    concerns: t("Students who asked for help, or whom someone worried about."),
    contacts: t("Phones and emails of students’ families and of staff."),
    enrollments: t("Which class each student is or was in, from which day to which."),
    guardians: t("Which adult may see, pick up and hear about each student."),
    meeting_slots: t("Times teachers offered to meet families, and who took them."),
    message_deliveries: t("What families answered, and when they opened a message."),
    person_notes: t("Notes about students and their health."),
    record_holds: t("Records nobody may delete yet, and why."),
    school_consents: t("What each family said yes or no to."),
    school_history: t("Who changed or opened what, and when."),
    school_join_asks: t("Who asked to join the school."),
    school_messages: t("What teachers and families wrote to each other."),
    school_people: t("Everybody at the school: students, their families and staff."),
    school_roles: t("What each person does at the school, and where."),
    student_courses: t("Where each student is in a language course."),
    student_emails: t("The emails students log in with."),
    student_words: t("The words each student learned in another language."),
  } satisfies Partial<Record<RecordFile, string>>;
}

/** Classes, and how they went. */
async function getClassFiles(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    absences: t("Days a student was away, and what the family said."),
    attendance_marks: t("Each student who was away or late when attendance was taken."),
    attendance_rolls: t("Each time attendance was taken."),
    class_sessions: t("What each class had planned for a day, and what it did."),
    class_subjects: t("The subjects of each class."),
    mark_columns: t("What each grade was given for."),
    marks: t("The grades teachers wrote."),
    school_classes: t("The school’s classes."),
    school_years: t("The school’s years, with their terms and rules."),
    term_results: t("Each student’s result in each subject and term."),
    training_lessons: t("The courses staff took, and how long they spent."),
  } satisfies Partial<Record<RecordFile, string>>;
}

/** What classes were given, and what it comes from. */
async function getWorkFiles(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    assignments: t("Everything classes were given: lessons, practice, tests and texts."),
    curriculum_frameworks: t("Lists of what to teach that the school made."),
    curriculum_item_lessons: t("Which lesson teaches each topic."),
    curriculum_item_skills: t("Which skills each topic has."),
    curriculum_items: t("The topics in the school’s own lists."),
    own_lessons: t("Lessons made from a teacher’s own file."),
    reading_texts: t("Texts teachers chose for reading aloud."),
    round_tests: t("Each grade and subject of a test many classes took."),
    skills: t("The name and the official codes of every skill in the other files."),
    teaching_plans: t("Class plans the school changed or wrote."),
    test_rounds: t("Tests many classes took at the same time."),
    work_answers: t("Each answer a student gave, and whether it was right."),
    works: t("What each student did of what they were given."),
    writing_tasks: t("Writing the school’s teachers prepared."),
  } satisfies Partial<Record<RecordFile, string>>;
}

/** What every file of tables is for, in one line. */
export async function getFileWords(locale: SupportedLocale): Promise<Record<RecordFile, string>> {
  const [people, classes, work] = await Promise.all([
    getPeopleFiles(locale),
    getClassFiles(locale),
    getWorkFiles(locale),
  ]);

  return { ...people, ...classes, ...work };
}

/** What a column may hold. */
export async function getColumnWords(locale: SupportedLocale): Promise<Record<ColumnType, string>> {
  const t = await getExtracted({ locale });

  return {
    day: t({ description: "What a column of a file holds: a date.", message: "Day" }),
    id: t({
      description: "What a column of a file holds: the code that tells one row from the others.",
      message: "Row code",
    }),
    list: t({ description: "What a column of a file holds: several things.", message: "List" }),
    moment: t({
      description: "What a column of a file holds: a date and a time.",
      message: "Day and time (UTC)",
    }),
    number: t({ description: "What a column of a file holds.", message: "Number" }),
    parts: t({
      description: "What a column of a file holds: several facts together, written as JSON.",
      message: "Details (JSON)",
    }),
    text: t({
      description: "[column-type] What a column of a file holds: words.",
      id: "columnText",
      message: "Text",
    }),
    yesNo: t({ description: "What a column of a file holds.", message: "Yes or no" }),
  };
}
