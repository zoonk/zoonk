import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type Said, toText } from "./history-entry";

type Kind =
  | "addReadySituation"
  | "answerShownPractice"
  | "keepSituation"
  | "openSituation"
  | "saveSituationPage";

/** The conversations its people practice. */
export async function getPracticeWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const t = await getExtracted({ locale, namespace: "history" });

  return {
    addReadySituation: ({ about, after }) =>
      t("added a practice from Zoonk: {title}", { title: about ?? toText(after.title) }),
    answerShownPractice: ({ about }) =>
      t("answered a practice {name} showed", { name: about ?? "" }),
    keepSituation: ({ about, after }) =>
      t("made a practice: {title}", { title: about ?? toText(after.title) }),
    openSituation: ({ about, after }) =>
      after.isOpen === true
        ? t({
            description:
              "A line of a company's history, in the past. “Practice” is the page's name, and {title} a conversation anybody can practice there now.",
            message: "put {title} in Practice for everybody",
            values: { title: about ?? "" },
          })
        : t("took {title} out of Practice", { title: about ?? "" }),
    saveSituationPage: ({ about, after }) =>
      t("changed a practice: {title}", { title: about ?? toText(after.title) }),
  };
}
