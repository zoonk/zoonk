import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted, getFormatter } from "next-intl/server";
import { type HistoryEntry, type Said, toText } from "./history-entry";

type Kind =
  | "addPoints"
  | "answerCourseQuestion"
  | "approveEdition"
  | "approveTraining"
  | "changeTraining"
  | "give"
  | "retireTraining"
  | "settlePoints"
  | "startBlankCourse"
  | "startCourse"
  | "stopGiving"
  | "takeLibraryCourse"
  | "writeToPeople";

/** What it teaches, and who gets it. */
export async function getCourseWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const [t, format] = await Promise.all([
    getExtracted({ locale, namespace: "history" }),
    getFormatter({ locale }),
  ]);

  const toStart = ({ about, after }: HistoryEntry) =>
    t("started a course: {title}", { title: about ?? toText(after.title) });

  return {
    addPoints: ({ about }) => t("added what was missing to {course}", { course: about ?? "" }),
    answerCourseQuestion: ({ about }) =>
      t("answered a question about {course}", { course: about ?? "" }),
    approveEdition: ({ about }) =>
      t("said yes to another language of {course}", { course: about ?? "" }),
    approveTraining: ({ about }) => t("said yes to {course}", { course: about ?? "" }),
    changeTraining: ({ about, after }) =>
      after.isOpen === undefined
        ? t("changed {course}", { course: about ?? "" })
        : t("changed who can take {course}", { course: about ?? "" }),
    give: ({ after, to }) =>
      to.length > 0
        ? t("gave {title} to {names}", { names: format.list(to), title: toText(after.title) })
        : t("gave {title} to everybody", { title: toText(after.title) }),
    retireTraining: ({ about }) => t("retired {course}", { course: about ?? "" }),
    settlePoints: ({ about, after }) =>
      after.as === "leftOut"
        ? t("left something out of {course} on purpose", { course: about ?? "" })
        : t("checked what {course} says", { course: about ?? "" }),
    startBlankCourse: toStart,
    startCourse: toStart,
    stopGiving: ({ before }) => t("stopped giving {title}", { title: toText(before.title) }),
    takeLibraryCourse: ({ about, after }) =>
      t("added a course from Zoonk: {title}", { title: about ?? toText(after.title) }),
    writeToPeople: ({ after }) =>
      t("{count, plural, one {wrote to # person} other {wrote to # people}} about {title}", {
        count: Number(toText(after.people)),
        title: toText(after.title),
      }),
  };
}
