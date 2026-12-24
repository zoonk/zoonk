import "server-only";
import { type StudentRecord } from "@zoonk/core/schools/data/read-students";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

type Meaning = StudentRecord["years"][number]["days"][number]["meaning"];

/** What a note says happened, in our words. A school's own stay as they're written. */
async function getNoteKinds(locale: SupportedLocale): Promise<Partial<Record<string, string>>> {
  const t = await getExtracted({ locale });

  return {
    helped: t("Helped someone"),
    hurtSomeone: t("Hurt someone"),
    leftTheRoom: t("Left the room"),
    onThePhone: t("On the phone"),
    workedHard: t("Worked hard"),
  };
}

async function getMeanings(locale: SupportedLocale): Promise<Record<Meaning, string>> {
  const t = await getExtracted({ locale });

  return {
    excused: t({ description: "An absence with a reason the school took.", message: "Excused" }),
    late: t({ description: "A student came after the class began.", message: "Late" }),
    notExpected: t({
      description: "A day a student didn't have to come.",
      message: "Didn’t have to come",
    }),
    present: t({ description: "A student was in class.", message: "Here" }),
    unexcused: t({ description: "An absence nobody gave a reason for.", message: "Absent" }),
  };
}

/** Every word of the files a school takes with it, in the language of whoever takes them. */
export async function getRecordWords(locale: SupportedLocale) {
  const t = await getExtracted({ locale });
  const [meanings, noteKinds] = await Promise.all([getMeanings(locale), getNoteKinds(locale)]);

  return {
    absences: t({ description: "Over the days a student was away or late.", message: "Absences" }),
    askSomeone: t(
      "These aren’t here, because you can’t open them at your school. Whoever can may take them the same way.",
    ),
    attended: (rolls: number, away: number) =>
      t({
        description: "How many of the times attendance was taken a student was there.",
        message: "Here {here} of {rolls} times",
        values: { here: rolls - away, rolls },
      }),
    birthDate: t("Date of birth"),
    chooseStudent: t("Pick a student to read their grades, absences, work and notes."),
    className: t({ description: "The class a student is in.", message: "Class" }),
    day: t({ description: "Over a column of dates.", message: "Day" }),
    family: t({ description: "The adults of a student.", message: "Family" }),
    files: t({ description: "Over the files a student handed in.", message: "Files" }),
    findName: t({ description: "In a box that finds a student by name.", message: "Find a name" }),
    grade: t({ description: "Over a column of marks.", message: "Grade" }),
    grades: t({ description: "Over all of a student's marks.", message: "Grades" }),
    meanings,
    notes: t("Notes"),
    noteKind: (kind: string) => noteKinds[kind] ?? kind,
    number: t({ description: "A student's official number.", message: "Number" }),
    reason: t({ description: "Why a student was away.", message: "Reason" }),
    reply: t({ description: "What a teacher answered about a work.", message: "Teacher’s reply" }),
    startHere: t({
      description: "The name of the first file to open, in a folder with a school's records.",
      message: "Start here",
    }),
    students: t("Students"),
    studentsFolder: t({
      description: "The name of a folder with one page for each student.",
      message: "Students",
    }),
    subject: t({ description: "Over a column of school subjects.", message: "Subject" }),
    tables: t({
      description: "The name of a folder with every table, to open in a spreadsheet or another system.",
      message: "Tables",
    }),
    tablesHelp: t(
      "The “Tables” folder has everything as spreadsheets, to open in Excel or bring into another system.",
    ),
    takenOn: (day: string) =>
      t({
        description: "Under a school's name, on the first page of its downloaded records.",
        message: "Everything as it was on {day}",
        values: { day },
      }),
    term: t({ description: "Over a column of school terms.", message: "Term" }),
    title: t({ description: "Over a column with what a mark was for.", message: "What for" }),
    work: t({ description: "Over what a student handed in.", message: "Work" }),
  };
}

export type RecordWords = Awaited<ReturnType<typeof getRecordWords>>;
