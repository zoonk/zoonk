import "server-only";
import { type ActivityRow } from "@zoonk/core/schools/results/report-rows";
import { type SkillLevel } from "@zoonk/core/schools/skills/skill-level";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { getLearningColumns } from "./learning-columns";
import { getPlaceColumns, getUseColumns } from "./report-columns";

async function getTabWords(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    activities: t({
      description: "The name of a spreadsheet's tab: a row for each student and each activity.",
      message: "Activities",
    }),
    classes: t({ description: "The groups of students a school teaches.", message: "Classes" }),
    learning: t({
      description:
        "[school-learning] One of two pages of a school's results: what its students know. The other is “Use”.",
      id: "schoolLearning",
      message: "Learning",
    }),
    readMe: t({
      description: "The name of the first tab of a spreadsheet, which explains the others.",
      message: "Read me",
    }),
    skills: t({
      description: "The name of a spreadsheet's tab: a row for each skill of each school.",
      message: "Skills",
    }),
    students: t("Students"),
    use: t({
      description:
        "[noun] One of two pages of a school's results: how many students did some work. The other is “Learning”.",
      message: "Use",
    }),
  };
}

/** What each tab is, for the one that explains the file. */
async function getAbouts(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    activities: t("A row for each student and each activity they were given."),
    classLearning: t(
      "A row for each skill the class was asked about: how many students stand where.",
    ),
    classUse: t("A row for each activity: how many students did it. It says nothing of how well."),
    classes: t("A row for each class and subject: how its questions and its grades went."),
    schoolLearning: t("A row for each skill of each grade: how many students stand where."),
    students: t("A row for each student and each skill they were asked about."),
    townLearning: t("A row for each school, grade and subject: how many questions went right."),
    townSkills: t("The same for each skill the questions were about."),
    use: t(
      "A row for each month, grade and subject: how many students did some work. It says nothing of how well.",
    ),
  };
}

async function getFacts(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    fewStudents: t(
      "With fewer than five students a number would be about them, so it’s left empty. So is any number that would give theirs away.",
    ),
    levels: t(
      "A level comes from a student’s last four answers on a skill, the first time each question was asked: at least three right is “Knows it”, at least three wrong is “Needs a hand”, and two of each is “Getting there”. With only two or three answers, all right is “Knows it”, all wrong is “Needs a hand”, and some of each is “Getting there”. A single answer has no level yet.",
    ),
    madeOn: (day: string) =>
      t({
        description: "In a downloaded spreadsheet. {day} is a date.",
        message: "Made on {day}",
        values: { day: formatIsoDate({ isoDate: day, locale, today: day, year: "always" }) },
      }),
    ofEveryDay: t(
      "The numbers in “Learning” and “Skills” are from what students were asked in the last three months.",
    ),
    ofTest: (title: string) =>
      t({
        description:
          "Which test the numbers in two of a spreadsheet's tabs are from. {title} is its name. “Learning” and “Skills” are the tabs' names, as translated elsewhere.",
        message: "The numbers in “Learning” and “Skills” are from this test: {title}",
        values: { title },
      }),
    readBySchool: t(
      "It names students. Only whoever teaches them or answers for the school’s records may read it.",
    ),
    readByStaff: t("It names nobody. It’s for whoever leads the school."),
    readByTown: t("It names nobody. It’s for the town’s education office."),
    tookPart: ({ done, of }: { done: number; of: number }) =>
      t({
        description: "How many students of a class did at least one of its activities in a term.",
        message:
          "{done, number} of {of, number} students took part: they finished or handed in at least one activity.",
        values: { done, of },
      }),
  };
}

async function getValueWords(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  const kinds: Record<ActivityRow["kind"], string> = {
    file: t("Something to hand in"),
    lesson: t({ description: "One lesson of a course.", message: "Lesson" }),
    practice: t({
      description: "[class-exercises] A few questions a teacher gives a class.",
      id: "schoolPractice",
      message: "Practice",
    }),
    quickCheck: t({
      description: "Questions a teacher asks a whole class at once.",
      message: "Asked in class",
    }),
    readAloud: t({
      description: "[noun] A text a child reads out loud.",
      message: "Reading aloud",
    }),
    test: t({
      description: "[school-test] Questions a class answers, for a grade or not.",
      id: "schoolTest",
      message: "Test",
    }),
    writing: t({
      description: "Something a teacher may give a class: a text for them to write.",
      message: "Writing",
    }),
  };

  const ownPaths = t({
    description:
      "In a list of a class's work: what some students do beside the class, each on their own.",
    message: "Their own paths",
  });

  return { kinds, no: t("No"), ownPaths, yes: t("Yes") };
}

/** Every word of the spreadsheets a school or a town takes, in the language of whoever takes them. */
export async function getReportWords(locale: SupportedLocale) {
  const [about, facts, learning, place, tabs, use, values] = await Promise.all([
    getAbouts(locale),
    getFacts(locale),
    getLearningColumns(locale),
    getPlaceColumns(locale),
    getTabWords(locale),
    getUseColumns(locale),
    getValueWords(locale),
  ]);

  const levels: Record<SkillLevel, string> = {
    gettingThere: learning.gettingThere.heading,
    knows: learning.knows.heading,
    needsHand: learning.needsHand.heading,
  };

  return { about, facts, learning, levels, place, tabs, use, values };
}

export type ReportWords = Awaited<ReturnType<typeof getReportWords>>;
