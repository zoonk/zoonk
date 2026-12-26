import "server-only";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { readWords } from "../read-words";
import { type Said, toNames, toText } from "./history-entry";

type Kind =
  | "addPastTraining"
  | "addSignedSheet"
  | "answerCertificate"
  | "answerLawQuestion"
  | "changeLawCourse"
  | "correctProof"
  | "countLooseRecords"
  | "excusePerson"
  | "makeInspectorLink"
  | "recordTaught"
  | "saveLawPart"
  | "setUpLaws"
  | "stopInspectorLink"
  | "tellLawChange"
  | "tickDuty"
  | "undoPastTraining";

export async function getRequiredWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const t = await getExtracted({ locale, namespace: "history" });

  return {
    addPastTraining: ({ after }) =>
      t(
        "added {count, plural, one {# course people did} other {# courses people did}} before Zoonk",
        { count: Number(toText(after.added)) },
      ),
    addSignedSheet: ({ about }) => t("added the signed sheet of {course}", { course: about ?? "" }),
    answerCertificate: ({ about, after }) =>
      after.counts === true
        ? t("said yes to a certificate {name} sent", { name: about ?? "" })
        : t("said no to a certificate {name} sent", { name: about ?? "" }),
    answerLawQuestion: () => t("answered a question about what the law asks"),
    changeLawCourse: ({ about }) =>
      t("made {course} the company’s own, to change it", { course: about ?? "" }),
    correctProof: ({ about }) => t("corrected a record of {name}", { name: about ?? "" }),
    countLooseRecords: ({ about, after }) =>
      t(
        "counted {count, plural, one {# record} other {# records}} from before Zoonk for {course}",
        { count: Number(toText(after.added)), course: about ?? "" },
      ),
    excusePerson: ({ about, after }) =>
      after.until === null
        ? t("stopped excusing {name}", { name: about ?? "" })
        : t("excused {name} until {day}", {
            day: formatIsoDate({
              isoDate: toText(after.until),
              locale,
              role: "sentence",
              today: toText(after.until),
            }),
            name: about ?? "",
          }),
    makeInspectorLink: () => t("made a link for an inspector"),
    recordTaught: ({ about, after }) =>
      t("recorded {course}, taught in person to {count, plural, one {# person} other {# people}}", {
        count: Number(toText(after.people)),
        course: about ?? "",
      }),
    saveLawPart: ({ about }) =>
      t("changed the company’s part of {course}", { course: about ?? "" }),
    setUpLaws: ({ after }) =>
      t(
        "{count, plural, one {added # course the law asks for} other {added # courses the law asks for}}",
        { count: toNames(after.cardIds).length },
      ),
    stopInspectorLink: () => t("stopped an inspector’s link"),
    tellLawChange: ({ about }) => t("told people what’s new in {course}", { course: about ?? "" }),
    tickDuty: ({ about, after }) => {
      const ask = findLawCard(toText(after.cardId))?.asks.find(({ id }) => id === after.askId);
      const thing = ask?.by === "company" ? readWords(ask.todo, locale) : "";
      const values = { course: about ?? "", thing };

      return after.isDone === true
        ? t("ticked “{thing}” in {course}", values)
        : t("unticked “{thing}” in {course}", values);
    },
    undoPastTraining: () => t("took back a list of courses from before Zoonk"),
  };
}
