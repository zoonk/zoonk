import "server-only";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted, getFormatter } from "next-intl/server";
import { type HistoryEntry, type Said, toNames, toText } from "./history-entry";

type Kind =
  | "addLanguage"
  | "addWordsLanguage"
  | "addPoints"
  | "answerCourseQuestion"
  | "approveEdition"
  | "approveTraining"
  | "askColleague"
  | "askForFix"
  | "askToSign"
  | "changeDay"
  | "changeInWords"
  | "changeTheirDay"
  | "changeTraining"
  | "checkCourse"
  | "dropCourseChanges"
  | "give"
  | "publishCourseChanges"
  | "retireTraining"
  | "sayStillRight"
  | "setCourseMark"
  | "setCoursePolicy"
  | "setOpeningPractice"
  | "settlePoints"
  | "startBlankCourse"
  | "startCourse"
  | "stopGiving"
  | "takeBack"
  | "takeLibraryCourse"
  | "updateLanguage"
  | "writeCourse"
  | "writeCourseTest"
  | "writeToPeople"
  | "writeWhatFailed";

function readMonths(by: unknown): number | null {
  return typeof by === "object" && by && "months" in by ? Number(by.months) : null;
}

/** By when, as the history kept it: a day, or so long after somebody's first day. */
async function getDueWords(locale: SupportedLocale): Promise<(by: unknown) => string | null> {
  const t = await getExtracted({ locale, namespace: "history" });

  const toWords = (by: unknown) => {
    if (typeof by === "number") {
      return t("{days, plural, one {# day after they start} other {# days after they start}}", {
        days: by,
      });
    }

    const months = readMonths(by);

    if (months) {
      return t(
        "{count, plural, one {# month after they start} other {# months after they start}}",
        { count: months },
      );
    }

    const isoDate = toText(by);
    return isoDate ? formatIsoDate({ isoDate, locale, role: "sentence", today: isoDate }) : null;
  };

  return toWords;
}

export async function getCourseWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const [t, format, toDay] = await Promise.all([
    getExtracted({ locale, namespace: "history" }),
    getFormatter({ locale }),
    getDueWords(locale),
  ]);

  const languages = new Intl.DisplayNames(locale, { type: "language" });
  const toLanguage = (code: unknown) => (toText(code) ? (languages.of(toText(code)) ?? "") : "");

  const toStart = ({ about, after }: HistoryEntry) =>
    t("started a course: {title}", { title: about ?? toText(after.title) });

  return {
    addLanguage: ({ about, after }) =>
      t("added {language} to {course}", {
        course: about ?? "",
        language: toLanguage(after.language),
      }),
    addPoints: ({ about }) => t("added what was missing to {course}", { course: about ?? "" }),
    addWordsLanguage: ({ about, after }) =>
      t("had what the company wrote for {course} written in {language}", {
        course: about ?? "",
        language: toLanguage(after.language),
      }),
    answerCourseQuestion: ({ about }) =>
      t("answered a question about {course}", { course: about ?? "" }),
    approveEdition: ({ about }) =>
      t("said yes to another language of {course}", { course: about ?? "" }),
    approveTraining: ({ about }) => t("said yes to {course}", { course: about ?? "" }),
    askColleague: ({ about, after }) =>
      t("asked {name} a question about {course}", {
        course: about ?? "",
        name: toText(after.asked),
      }),
    askForFix: ({ about }) => t("said {course} needs fixing", { course: about ?? "" }),
    askToSign: ({ about, after }) =>
      t("made {title} something to sign", { title: about ?? toText(after.title) }),
    changeDay: ({ after }) => {
      const day = toDay(after.by);
      const title = toText(after.title);

      return day
        ? t("changed the day of {title}: {day}", { day, title })
        : t("removed the date of {title}", { title });
    },
    changeInWords: ({ about }) => t("asked for a change in {course}", { course: about ?? "" }),
    changeTheirDay: ({ about, after }) => {
      const day = toDay(after.by);
      const [name, title] = [about ?? "", toText(after.title)];

      return day
        ? t("changed {name}’s day for {title}: {day}", { day, name, title })
        : t("removed the date of {title} for {name}", { name, title });
    },
    changeTraining: ({ about, after }) =>
      after.isOpen === undefined
        ? t({
            description:
              "[changed-course] In a company's history, after somebody's name. {course} is a course's name.",
            message: "changed {course}",
            values: { course: about ?? "" },
          })
        : t("changed who can take {course}", { course: about ?? "" }),
    checkCourse: ({ about }) => t("had {course} checked again", { course: about ?? "" }),
    dropCourseChanges: ({ about }) =>
      t({
        description:
          "A line of a company's history, in the past: somebody threw away new versions of a course's lessons.",
        message: "left {course} as it was",
        values: { course: about ?? "" },
      }),
    give: ({ after }) => {
      const names = toNames(after.to);
      const title = toText(after.title);

      if (after.forEveryone === true) {
        return t("gave {title} to everybody", { title });
      }

      return names.length > 0
        ? t("gave {title} to {names}", { names: format.list(names), title })
        : t("{count, plural, one {gave {title} to # person} other {gave {title} to # people}}", {
            count: Number(toText(after.people)),
            title,
          });
    },
    publishCourseChanges: ({ about }) => t("updated {course}", { course: about ?? "" }),
    retireTraining: ({ about }) => t("took {course} off the list", { course: about ?? "" }),
    sayStillRight: ({ about }) => t("said {course} is still right", { course: about ?? "" }),
    setCourseMark: ({ about, after }) =>
      after.mark === null
        ? t("took the test out of {course}", { course: about ?? "" })
        : t("set the test of {course}: {mark}% to pass", {
            course: about ?? "",
            mark: toText(after.mark),
          }),
    setCoursePolicy: ({ about, after }) =>
      after.document
        ? t("asked for {document} to be signed in {course}", {
            course: about ?? "",
            document: toText(after.document),
          })
        : t("stopped asking for a signature in {course}", { course: about ?? "" }),
    setOpeningPractice: ({ about, after, before }) =>
      after.practice
        ? t("put {practice} at the start of {course}", {
            course: about ?? "",
            practice: toText(after.practice),
          })
        : t({
            description:
              "[practice-out] In a company's history, after somebody's name. {practice} is a conversation to practice, and {course} the course it was in.",
            message: "took {practice} out of {course}",
            values: { course: about ?? "", practice: toText(before.practice) },
          }),
    settlePoints: ({ about, after }) =>
      after.as === "leftOut"
        ? t("left something out of {course} on purpose", { course: about ?? "" })
        : t("checked what {course} says", { course: about ?? "" }),
    startBlankCourse: toStart,
    startCourse: toStart,
    stopGiving: ({ before }) => {
      const names = toNames(before.to);
      const title = toText(before.title);

      return names.length > 0
        ? t("stopped giving {title} to {names}", { names: format.list(names), title })
        : t("stopped giving {title}", { title });
    },
    takeBack: ({ about, before }) =>
      t("took {title} back from {name}", { name: about ?? "", title: toText(before.title) }),
    takeLibraryCourse: ({ about, after }) =>
      t("added a course from Zoonk: {title}", { title: about ?? toText(after.title) }),
    updateLanguage: ({ about, after }) =>
      t("updated {course} in {language}", {
        course: about ?? "",
        language: toLanguage(after.language),
      }),
    writeCourse: ({ about }) => t("had the lessons of {course} written", { course: about ?? "" }),
    writeCourseTest: ({ about }) => t("had a test written for {course}", { course: about ?? "" }),
    writeToPeople: ({ after }) => {
      const count = Number(toText(after.people));
      const title = toText(after.title);

      return title
        ? t("{count, plural, one {wrote to # person} other {wrote to # people}} about {title}", {
            count,
            title,
          })
        : t("{count, plural, one {wrote to # person} other {wrote to # people}}", { count });
    },
    writeWhatFailed: ({ about }) =>
      t("had the missing lessons of {course} written again", { course: about ?? "" }),
  };
}
