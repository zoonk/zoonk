import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type Said, toText } from "./history-entry";

type Kind =
  | "addDocumentAddress"
  | "addDocumentFile"
  | "addLesson"
  | "declineProposal"
  | "hideNamesFromAi"
  | "letAiPropose"
  | "makeSentSituation"
  | "readDocumentAgain"
  | "showNamesToAi"
  | "skipUnreadPages"
  | "takeOutDocument";

export async function getSourceWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const t = await getExtracted({ locale, namespace: "history" });

  return {
    addDocumentAddress: ({ about, after }) =>
      t("added a document: {title}", { title: about ?? toText(after.address) }),
    addDocumentFile: ({ after }) => t("added a document: {title}", { title: toText(after.file) }),
    addLesson: ({ about, after }) =>
      t("added the lesson {title} to {course}", {
        course: about ?? "",
        title: toText(after.title),
      }),
    declineProposal: () => t("said no to what an AI suggested"),
    hideNamesFromAi: () => t("stopped your own AI from seeing names"),
    letAiPropose: ({ after }) =>
      after.proposes === true
        ? t("let your own AI suggest courses")
        : t("stopped your own AI from suggesting courses"),
    makeSentSituation: ({ about, after }) =>
      t("added a practice an AI wrote: {title}", { title: about ?? toText(after.title) }),
    readDocumentAgain: ({ about }) => t("had {title} read again", { title: about ?? "" }),
    showNamesToAi: () => t("let your own AI see names"),
    skipUnreadPages: ({ about }) =>
      t("used {title} without the pages nobody could read", { title: about ?? "" }),
    takeOutDocument: ({ before }) =>
      t("took out a document: {title}", { title: toText(before.title) }),
  };
}
