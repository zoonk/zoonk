import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted, getFormatter } from "next-intl/server";
import { type Said, toText } from "./history-entry";

type Kind =
  | "changeCompanySettings"
  | "changeLogo"
  | "changeNoticeLine"
  | "changeWhoLearnsAlone"
  | "changeWorkingHours"
  | "openCompany"
  | "ownerByDomain"
  | "sendNotice";

/** The parts of a company's page, as a line names them. */
async function getFieldNames(locale: SupportedLocale): Promise<Readonly<Record<string, string>>> {
  const t = await getExtracted({ locale, namespace: "history" });

  return {
    city: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "the city",
    }),
    color: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "the color",
    }),
    country: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "the country",
    }),
    languages: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "the languages",
    }),
    name: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "the name",
    }),
    region: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "the state",
    }),
    size: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "how many people work there",
    }),
    timeZone: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "the time zone",
    }),
    wordsItAvoids: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "words we never use",
    }),
    wordsItUses: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "words we use",
    }),
    work: t({
      description:
        "In a company's history, after “changed”: a part of the company's page that somebody changed.",
      message: "what the company has",
    }),
  };
}

/** The company itself: its page, its hours, what it tells people and who owns it. */
export async function getCompanyWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const [t, format, fields] = await Promise.all([
    getExtracted({ locale, namespace: "history" }),
    getFormatter({ locale }),
    getFieldNames(locale),
  ]);

  return {
    changeCompanySettings: ({ after }) =>
      t({
        description:
          "[changed-facts] In a company's history, after somebody's name. {things} lists facts, such as the city and the color.",
        message: "changed {things}",
        values: { things: format.list(Object.keys(after).map((key) => fields[key] ?? key)) },
      }),
    changeLogo: ({ after }) =>
      after.has === true ? t("changed the logo") : t("took the logo off"),
    changeNoticeLine: () => t("changed what people are told"),
    changeWhoLearnsAlone: () => t("changed who can learn anything they want"),
    changeWorkingHours: ({ about }) =>
      about
        ? t("changed when messages may reach {team}", { team: about })
        : t("changed when messages may leave"),
    openCompany: ({ after }) => t("opened {company}", { company: toText(after.name) }),
    ownerByDomain: ({ about, after }) =>
      t("made {name} the owner, by the company’s email", { name: about ?? toText(after.name) }),
    sendNotice: ({ after }) =>
      t("sent what people are told to {count} people", { count: toText(after.people) }),
  };
}
