import "server-only";
import { type StudentRecord } from "@zoonk/core/schools/data/read-students";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { getColumnWords, getFileWords } from "./file-words";

type Meaning = StudentRecord["years"][number]["days"][number]["meaning"];

/** What a note says happened, in our words. A school's own stay as they're written. */
async function getNoteKinds(locale: SupportedLocale): Promise<Partial<Record<string, string>>> {
  const t = await getExtracted({ locale });

  return {
    // copied-on-purpose: a word is translated where it's written. A screen's come from a hook in the reader's language, a file's from this call in the file's own.
    goodToKnow: t({
      description: "A kind of note about a student: something that helps whoever teaches them.",
      message: "Good to know",
    }),
    helped: t("Helped someone"),
    hurtSomeone: t("Hurt someone"),
    leftTheRoom: t("Left the room"),
    onThePhone: t("On the phone"),
    talkedWithFamily: t("Talked with the family"),
    workedHard: t("Worked hard"),
  };
}

/** Who an adult is to a child. A word the school wrote itself stays as it is. */
async function getRelations(locale: SupportedLocale): Promise<Partial<Record<string, string>>> {
  const t = await getExtracted({ locale });

  return {
    // copied-on-purpose: as with a note's kinds, a hook gives a screen its words and this gives a file its own.
    aunt: t("Aunt"),
    father: t("Father"),
    grandfather: t("Grandfather"),
    grandmother: t("Grandmother"),
    guardian: t({ description: "An adult who answers for a child.", message: "Guardian" }),
    mother: t("Mother"),
    uncle: t("Uncle"),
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

  const [columnTypes, fileWords, meanings, noteKinds, relations] = await Promise.all([
    getColumnWords(locale),
    getFileWords(locale),
    getMeanings(locale),
    getNoteKinds(locale),
    getRelations(locale),
  ]);

  return {
    absences: t({ description: "Over the days a student was away or late.", message: "Absences" }),
    attended: (rolls: number, away: number) =>
      t({
        description: "How many of the times attendance was taken a student was there.",
        message: "Here {here} of {rolls} times",
        values: { here: String(rolls - away), rolls: String(rolls) },
      }),
    birthDate: t("Date of birth"),
    chooseStudent: t("Pick a student to read their grades, absences, work and notes."),
    className: t({ description: "The class a student is in.", message: "Class" }),
    column: t({
      description: "Over the names of a file's columns, in a table that explains them.",
      message: "Column",
    }),
    columnTypes,
    comment: t({ description: "What a teacher wrote about a student's term.", message: "Comment" }),
    day: t({ description: "Over a column of dates.", message: "Day" }),
    family: t({ description: "The adults of a student.", message: "Family" }),
    fileHelp: t(
      "Press a file to see its columns. A code in one file finds its row in another. What everyone shares, such as a lesson of ours, has a code and no file here.",
    ),
    fileWords,
    files: t({ description: "Over the files a student handed in.", message: "Files" }),
    findName: t({ description: "In a box that finds a student by name.", message: "Find a name" }),
    grade: t({ description: "Over a column of the grades a student got.", message: "Result" }),
    grades: t({ description: "Over all of a student's marks.", message: "Grades" }),
    homeAddress: t("Home address"),
    meanings,
    noteKind: (kind: string) => noteKinds[kind] ?? kind,
    notes: t("Teachers’ notes"),
    number: t({ description: "A student's official number.", message: "Number" }),
    pointsTo: t({
      description: "Over the name of the file whose rows a column's codes are of.",
      message: "Finds its row in",
    }),
    privateHelp: t(
      "At your school, few people can open these, or only the two who wrote to each other. They’re here because the school answers for them. Don’t pass them on.",
    ),
    privateTitle: t({ description: "Over what few people may read.", message: "Private" }),
    reason: t({ description: "Why a student was away.", message: "Reason" }),
    relation: (relation: string) => relations[relation] ?? relation,
    reply: t({ description: "What a teacher answered about a work.", message: "Teacher’s reply" }),
    results: t({
      description: "Over a student's result in each term.",
      message: "Through the year",
    }),
    startHere: t({
      description: "The name of the first file to open, in a folder with a school's records.",
      message: "Read this first",
    }),
    students: t("Students"),
    studentsFolder: t({
      description: "The name of a folder with one page for each student.",
      message: "Students",
    }),
    subject: t({ description: "Over a column of school subjects.", message: "Subject" }),
    tables: t({
      description:
        "The name of a folder with every table, to open in a spreadsheet or another system.",
      message: "Spreadsheets",
    }),
    tablesHelp: t(
      "The “Spreadsheets” folder has everything, to open in Excel or bring into another system.",
    ),
    takenOn: (day: string) =>
      t({
        description: "Under a school's name, on the first page of its downloaded records.",
        message: "Everything as it was on {day}",
        values: { day },
      }),
    term: t({ description: "Over a column of school terms.", message: "When" }),
    title: t({ description: "Over a column with what a mark was for.", message: "What for" }),
    type: t({
      description: "Over what each column of a file holds, such as “Number” or “Text”.",
      message: "What it holds",
    }),
    work: t({
      description: "[class-work] Over what a student handed in.",
      id: "classWork",
      message: "Work",
    }),
  };
}

export type RecordWords = Awaited<ReturnType<typeof getRecordWords>>;
