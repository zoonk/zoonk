import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type Column } from "./write-workbook";

const WIDTHS = { code: 14, name: 30, number: 14, short: 16, subject: 20, title: 44 };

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
      meaning: t("How many students finished it or handed it in."),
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

/** How well. */
export async function getLearningColumns(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    asked: {
      heading: t({
        description: "Over a column: how many questions a student answered.",
        message: "Questions answered",
      }),
      kind: "number",
      meaning: t("How many of its questions the student answered. Empty when it has none to mark."),
      width: WIDTHS.number,
    },
    average: {
      heading: t({ description: "Over a column of average grades.", message: "Average grade" }),
      kind: "number",
      meaning: t(
        "The average of the class’s closed grades, on the school’s own scale. Empty when grades are letters or words.",
      ),
      width: WIDTHS.number,
    },
    averageBefore: {
      heading: t({
        description: "Over a column of average grades in the school term before.",
        message: "Average grade, term before",
      }),
      kind: "number",
      meaning: t("The same average in the term before."),
      width: WIDTHS.number,
    },
    change: {
      heading: t({
        description: "Over a column: by how many points a share rose or fell.",
        message: "Points up or down",
      }),
      kind: "number",
      meaning: t(
        "By how many points the right answers rose or fell since the test before, on the questions both asked, or since the three months before.",
      ),
      width: WIDTHS.number,
    },
    gettingThere: {
      heading: t({
        description:
          "[skill-level] A student got about half of the last questions on a skill right.",
        message: "Getting there",
      }),
      kind: "number",
      meaning: t("How many students are getting there."),
      width: WIDTHS.number,
    },
    knows: {
      heading: t({
        description: "[skill-level] A student got most of the last questions on a skill right.",
        message: "Knows it",
      }),
      kind: "number",
      meaning: t("How many students know it."),
      width: WIDTHS.number,
    },
    lastAnswers: {
      heading: t({
        description:
          "Over a column: how many of a student's last answers are counted, four at most.",
        message: "Last answers",
      }),
      kind: "number",
      meaning: t(
        "How many of the student’s last answers on this skill the level comes from: four at most.",
      ),
      width: WIDTHS.number,
    },
    lastOn: {
      heading: t({
        description: "Over a column: the day a student last answered about a skill.",
        message: "Last day",
      }),
      kind: "day",
      meaning: t("The day of the student’s last answer on this skill."),
      width: WIDTHS.number,
    },
    level: {
      heading: t({
        description: "Over a column: whether a student knows a skill.",
        message: "Level",
      }),
      kind: "text",
      meaning: t(
        "Where the student stands on this skill. Empty after a single answer, which says nothing yet.",
      ),
      width: WIDTHS.short,
    },
    needsHand: {
      heading: t({
        description: "[skill-level] A student got most of the last questions on a skill wrong.",
        message: "Needs a hand",
      }),
      kind: "number",
      meaning: t("How many students need a hand with it."),
      width: WIDTHS.number,
    },
    right: {
      heading: t({
        description: "Over a column: how many questions a student got right.",
        message: "Answered right",
      }),
      kind: "number",
      meaning: t("How many of those the student got right."),
      width: WIDTHS.number,
    },
    rightShare: {
      heading: t({
        description:
          "[accuracy-rate] Over a column: what part of their questions students got right.",
        message: "Right answers",
      }),
      kind: "percent",
      meaning: t("What part of the questions students got right the first time."),
      width: WIDTHS.number,
    },
    rightShareBefore: {
      heading: t({
        description:
          "Over a column: what part of their questions students got right in the school term before.",
        message: "Right answers, term before",
      }),
      kind: "percent",
      meaning: t("The same in the term before."),
      width: WIDTHS.number,
    },
    students: {
      heading: t("Students"),
      kind: "number",
      meaning: t("How many students those numbers are from."),
      width: WIDTHS.number,
    },
  } as const satisfies Record<string, Column>;
}
