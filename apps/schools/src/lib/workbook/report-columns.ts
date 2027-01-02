import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { WIDTHS } from "./column-widths";
import { type Column } from "./write-workbook";

/** Who, where and what: the columns several tabs share. */
export async function getPlaceColumns(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    activity: {
      heading: t({
        description: "Over a column of what a class was given to do, by its title.",
        message: "Activity name",
      }),
      kind: "text",
      meaning: t("What the class was given to do, by its title."),
      width: WIDTHS.title,
    },
    className: {
      heading: t({ description: "The class a student is in.", message: "Class" }),
      kind: "text",
      meaning: t("The class, as the school calls it."),
      width: WIDTHS.short,
    },
    codes: {
      heading: t({
        description: "Over a column of an official curriculum's codes, such as EF07MA02.",
        message: "Code",
      }),
      kind: "text",
      meaning: t("The skill’s code in the official curriculum. Empty when it has none."),
      width: WIDTHS.code,
    },
    day: {
      heading: t({ description: "Over a column of dates.", message: "Day" }),
      kind: "day",
      meaning: t("The day it was given, or the day of a test."),
      width: WIDTHS.number,
    },
    grade: {
      heading: t({ description: "Over a column of school years.", message: "Grade" }),
      kind: "text",
      meaning: t("The students’ school year."),
      width: WIDTHS.short,
    },
    kind: {
      heading: t({ description: "Over a column of kinds of activity.", message: "Kind" }),
      kind: "text",
      meaning: t("What kind of activity it is, such as a lesson or a test."),
      width: WIDTHS.short,
    },
    month: {
      heading: t({ description: "Over a list of months to pick from.", message: "Month" }),
      kind: "month",
      meaning: t("The month the work was finished in."),
      width: WIDTHS.short,
    },
    school: {
      heading: t({ description: "A page about one school of a town.", message: "School" }),
      kind: "text",
      meaning: t("The school’s name."),
      width: WIDTHS.name,
    },
    skill: {
      heading: t({ description: "Over a column of skills students learn.", message: "Skill" }),
      kind: "text",
      meaning: t("What students learn to do, in a few words."),
      width: WIDTHS.title,
    },
    student: {
      heading: t({ description: "Over a column of names.", message: "Student" }),
      kind: "text",
      meaning: t("The student’s name."),
      width: WIDTHS.name,
    },
    subject: {
      heading: t({ description: "Over a column of school subjects.", message: "Subject" }),
      kind: "text",
      meaning: t("The school subject."),
      width: WIDTHS.subject,
    },
  } as const satisfies Record<string, Column>;
}

/** How much was done. */
export async function getUseColumns(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    did: {
      heading: t({
        description: "Over a column: how many students finished or handed in some work.",
        message: "Students who did it",
      }),
      kind: "number",
      meaning: t(
        "How many students finished it or handed it in. Of their own paths, how many did all of theirs.",
      ),
      width: WIDTHS.number,
    },
    didAny: {
      heading: t({
        description: "Over a column: how many students finished or handed in any work that month.",
        message: "Students who did some work",
      }),
      kind: "number",
      meaning: t("How many students finished or handed in at least one activity that month."),
      width: WIDTHS.number,
    },
    each: {
      heading: t({
        description: "Over a column: how many activities a student did on average.",
        message: "Activities per student",
      }),
      kind: "number",
      meaning: t("The activities done, shared out among all the students enrolled."),
      width: WIDTHS.number,
    },
    enrolled: {
      heading: t({
        description: "Over a column: how many students are in a class or a grade.",
        message: "Students enrolled",
      }),
      kind: "number",
      meaning: t("How many students were in those classes that month."),
      width: WIDTHS.number,
    },
    isDone: {
      heading: t({
        description: "[work-done] Over a column of “Yes” and “No”.",
        id: "workDone",
        message: "Done",
      }),
      kind: "text",
      meaning: t("Whether the student finished it or handed it in."),
      width: WIDTHS.number,
    },
    of: {
      heading: t({
        description: "Over a column: how many students something was for.",
        message: "Students it was for",
      }),
      kind: "number",
      meaning: t("How many students it was given to."),
      width: WIDTHS.number,
    },
    pieces: {
      heading: t({
        description: "Over a column: how many activities students finished in all.",
        message: "Activities done",
      }),
      kind: "number",
      meaning: t(
        "How many activities they finished in all. One that two students did counts twice.",
      ),
      width: WIDTHS.number,
    },
    share: {
      heading: t({
        description: "Over a column: what part of the students did some work.",
        message: "Took part",
      }),
      kind: "percent",
      meaning: t("What part of those students did it."),
      width: WIDTHS.number,
    },
  } as const satisfies Record<string, Column>;
}
