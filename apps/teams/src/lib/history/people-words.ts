import "server-only";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted, getFormatter } from "next-intl/server";
import { type Said, toNames, toText } from "./history-entry";

type Kind =
  | "applyPeopleList"
  | "approvePeople"
  | "bringBackPerson"
  | "changeCompanySettings"
  | "changeGroupPeople"
  | "changeLastDay"
  | "changeNoticeLine"
  | "changeRole"
  | "changeWhoLearnsAlone"
  | "changeWorkingHours"
  | "declinePeople"
  | "inviteAgain"
  | "makeGroup"
  | "makeJoinLink"
  | "openCompany"
  | "openPerson"
  | "ownerByDomain"
  | "renameGroup"
  | "sendNotice"
  | "stopJoinLink"
  | "takeOutPerson"
  | "undoPeopleList";

/** The company, its people and its teams. */
export async function getPeopleWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const [t, format] = await Promise.all([
    getExtracted({ locale, namespace: "history" }),
    getFormatter({ locale }),
  ]);

  const roles: Readonly<Record<string, string>> = {
    learns: t("learns"),
    owns: t("owns it"),
    runs: t("runs it"),
    writes: t("writes"),
  };

  const fields: Readonly<Record<string, string>> = {
    city: t("the city"),
    color: t("the color"),
    country: t("the country"),
    languages: t("the languages"),
    name: t("the name"),
    region: t("the state"),
    size: t("how many people work there"),
    timeZone: t("the time zone"),
    wordsItAvoids: t("words we never use"),
    wordsItUses: t("words we use"),
    work: t("what the company has"),
  };

  return {
    applyPeopleList: ({ after }) => {
      const [added, changed, left] = [after.added, after.changed, after.left].map(Number);

      const parts = [
        added ? t("{count} new", { count: String(added) }) : null,
        changed ? t("{count} changed", { count: String(changed) }) : null,
        left ? t("{count} left", { count: String(left) }) : null,
      ].filter((part) => part !== null);

      return t("added a list: {what}", { what: format.list(parts, { type: "unit" }) });
    },
    approvePeople: ({ after }) => t("let {names} in", { names: format.list(toNames(after.names)) }),
    bringBackPerson: ({ about }) => t("brought {name} back", { name: about ?? "" }),
    changeCompanySettings: ({ after }) =>
      t("changed {things}", {
        things: format.list(Object.keys(after).map((key) => fields[key] ?? key)),
      }),
    changeGroupPeople: ({ about }) => t("changed who’s in {team}", { team: about ?? "" }),
    changeLastDay: ({ about, after }) =>
      after.day
        ? t("said {name}’s last day is {day}", {
            day: formatIsoDate({
              isoDate: toText(after.day),
              locale,
              role: "sentence",
              today: toText(after.day),
            }),
            name: about ?? "",
          })
        : t("said {name} stays", { name: about ?? "" }),
    changeNoticeLine: () => t("changed what people are told"),
    changeRole: ({ about, after, before }) =>
      t("changed what {name} does: from “{before}” to “{after}”", {
        after: roles[toText(after.role)] ?? "",
        before: roles[toText(before.role)] ?? "",
        name: about ?? "",
      }),
    changeWhoLearnsAlone: () => t("changed who can learn anything they want"),
    changeWorkingHours: ({ about }) =>
      about
        ? t("changed when messages may reach {team}", { team: about })
        : t("changed when messages may leave"),
    declinePeople: ({ before }) =>
      t("said no to {names}", { names: format.list(toNames(before.names)) }),
    inviteAgain: ({ about }) => t("invited {name} again", { name: about ?? "" }),
    makeGroup: ({ about, after }) =>
      t("made a team: {team}", { team: about ?? toText(after.name) }),
    makeJoinLink: ({ after }) =>
      t("made a link for {count} people", { count: toText(after.maxPeople) }),
    openCompany: ({ after }) => t("opened {company}", { company: toText(after.name) }),
    openPerson: ({ about }) => t("opened {name}’s page", { name: about ?? "" }),
    ownerByDomain: ({ about, after }) =>
      t("made {name} the owner, by the company’s email", { name: about ?? toText(after.name) }),
    renameGroup: ({ after, before }) =>
      t("renamed a team: “{before}” is “{after}”", {
        after: toText(after.name),
        before: toText(before.name),
      }),
    sendNotice: ({ after }) =>
      t("sent what people are told to {count} people", { count: toText(after.people) }),
    stopJoinLink: () => t("stopped a link"),
    takeOutPerson: ({ about }) => t("took {name} out", { name: about ?? "" }),
    undoPeopleList: () => t("undid a list"),
  };
}
