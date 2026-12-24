import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted, getFormatter } from "next-intl/server";
import { type HistoryEntry, type Said, toText } from "./history-entry";

type Kind =
  | "addLanguage"
  | "addPoints"
  | "answerCourseQuestion"
  | "approveEdition"
  | "approveTraining"
  | "askColleague"
  | "askToSign"
  | "changeInWords"
  | "changeTraining"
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
  | "takeLibraryCourse"
  | "updateLanguage"
  | "writeCourseTest"
  | "writeToPeople"
  | "writeWhatFailed";

/** What it teaches, and who gets it. */
export async function getCourseWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const [t, format] = await Promise.all([
    getExtracted({ locale, namespace: "history" }),
    getFormatter({ locale }),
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
    askToSign: ({ about, after }) =>
      t("made {title} something to sign", { title: about ?? toText(after.title) }),
    changeInWords: ({ about }) => t("asked for a change in {course}", { course: about ?? "" }),
    changeTraining: ({ about, after }) =>
      after.isOpen === undefined
        ? t("changed {course}", { course: about ?? "" })
        : t("changed who can take {course}", { course: about ?? "" }),
    dropCourseChanges: ({ about }) => t("left {course} as it was", { course: about ?? "" }),
    give: ({ after, to }) =>
      to.length > 0
        ? t("gave {title} to {names}", { names: format.list(to), title: toText(after.title) })
        : t("gave {title} to everybody", { title: toText(after.title) }),
    publishCourseChanges: ({ about }) => t("updated {course}", { course: about ?? "" }),
    retireTraining: ({ about }) => t("retired {course}", { course: about ?? "" }),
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
        : t("took {practice} out of {course}", {
            course: about ?? "",
            practice: toText(before.practice),
          }),
    settlePoints: ({ about, after }) =>
      after.as === "leftOut"
        ? t("left something out of {course} on purpose", { course: about ?? "" })
        : t("checked what {course} says", { course: about ?? "" }),
    startBlankCourse: toStart,
    startCourse: toStart,
    stopGiving: ({ before }) => t("stopped giving {title}", { title: toText(before.title) }),
    takeLibraryCourse: ({ about, after }) =>
      t("added a course from Zoonk: {title}", { title: about ?? toText(after.title) }),
    updateLanguage: ({ about, after }) =>
      t("updated {course} in {language}", {
        course: about ?? "",
        language: toLanguage(after.language),
      }),
    writeCourseTest: ({ about }) => t("had a test written for {course}", { course: about ?? "" }),
    writeToPeople: ({ after }) =>
      t("{count, plural, one {wrote to # person} other {wrote to # people}} about {title}", {
        count: Number(toText(after.people)),
        title: toText(after.title),
      }),
    writeWhatFailed: ({ about }) =>
      t("had the missing lessons of {course} written again", { course: about ?? "" }),
  };
}
