import "server-only";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted, getFormatter } from "next-intl/server";
import { type HistoryEntry, type Said, toNames, toText } from "./history-entry";

type Kind =
  | "answerForWhoTheyLead"
  | "applyPeopleList"
  | "approvePeople"
  | "bringBackPerson"
  | "changeBuddy"
  | "changeCompanySettings"
  | "changeGroupPeople"
  | "changeLastDay"
  | "changeLogo"
  | "changeNoticeLine"
  | "changePath"
  | "changeRole"
  | "changeWhoLearnsAlone"
  | "changeWorkingHours"
  | "declinePeople"
  | "dropPath"
  | "givePath"
  | "inviteAgain"
  | "makeGroup"
  | "makeJoinLink"
  | "makePath"
  | "openCompany"
  | "openPerson"
  | "ownerByDomain"
  | "renameGroup"
  | "sayAway"
  | "sendNotice"
  | "stopJoinLink"
  | "stopPath"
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

  const toDay = (day: unknown) =>
    formatIsoDate({ isoDate: toText(day), locale, role: "sentence", today: toText(day) });

  const toWho = ({ people, who }: HistoryEntry["after"]) => {
    const names = toNames(who);

    return names.length > 0
      ? format.list(names)
      : t("{count, plural, one {# person} other {# people}}", { count: Number(toText(people)) });
  };

  return {
    answerForWhoTheyLead: ({ about, after }) =>
      after.answer === "yes"
        ? t("ticked “{title}” for {name}", { name: about ?? "", title: toText(after.title) })
        : t("put “{title}” off for {name}", { name: about ?? "", title: toText(after.title) }),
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
    changeBuddy: ({ about, after }) =>
      after.buddy
        ? t("made {buddy} the buddy of {name}", { buddy: toText(after.buddy), name: about ?? "" })
        : t("said {name} has no buddy", { name: about ?? "" }),
    changeCompanySettings: ({ after }) =>
      t("changed {things}", {
        things: format.list(Object.keys(after).map((key) => fields[key] ?? key)),
      }),
    changeGroupPeople: ({ about, after, before }) => {
      const into = format.list(toNames(after.into));
      const outOf = format.list(toNames(before.outOf));
      const [came, went] = [toWho(after), toWho(before)] as const;

      if (Array.isArray(after.leads)) {
        return t("changed who leads {team}", { team: about ?? "" });
      }

      if (after.isMove === true) {
        return t("moved {who} from {before} to {after}", { after: into, before: outOf, who: came });
      }

      const parts = [
        into ? t("put {who} in {team}", { team: into, who: came }) : null,
        outOf ? t("took {who} out of {team}", { team: outOf, who: went }) : null,
      ].filter((part) => part !== null);

      return parts.length > 0
        ? format.list(parts)
        : t("changed who’s in {team}", { team: about ?? "" });
    },
    changeLastDay: ({ about, after }) =>
      after.day
        ? t("said {name}’s last day is {day}", { day: toDay(after.day), name: about ?? "" })
        : t("said {name} stays", { name: about ?? "" }),
    changeLogo: ({ after }) =>
      after.has === true ? t("changed the logo") : t("took the logo off"),
    changeNoticeLine: () => t("changed what people are told"),
    changePath: ({ after }) => t("changed {title}", { title: toText(after.title) }),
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
    dropPath: ({ before }) => t("deleted {title}", { title: toText(before.title) }),
    givePath: ({ after }) => {
      const names = toNames(after.to);
      const title = toText(after.title);

      return names.length > 0
        ? t("gave {title} to {names}", { names: format.list(names), title })
        : t("gave {title} to whoever joins", { title });
    },
    inviteAgain: ({ about }) => t("invited {name} again", { name: about ?? "" }),
    makeGroup: ({ about, after }) =>
      t("made a team: {team}", { team: about ?? toText(after.name) }),
    makeJoinLink: ({ after }) =>
      t("made a link for {count} people", { count: toText(after.maxPeople) }),
    makePath: ({ after }) => t("made {title}", { title: toText(after.title) }),
    openCompany: ({ after }) => t("opened {company}", { company: toText(after.name) }),
    openPerson: ({ about }) => t("opened {name}’s page", { name: about ?? "" }),
    ownerByDomain: ({ about, after }) =>
      t("made {name} the owner, by the company’s email", { name: about ?? toText(after.name) }),
    renameGroup: ({ after, before }) =>
      t("renamed a team: “{before}” is “{after}”", {
        after: toText(after.name),
        before: toText(before.name),
      }),
    sayAway: ({ about, after }) =>
      after.from
        ? t("said {name} is away", { name: about ?? "" })
        : t("said {name} is back", { name: about ?? "" }),
    sendNotice: ({ after }) =>
      t("sent what people are told to {count} people", { count: toText(after.people) }),
    stopJoinLink: () => t("stopped a link"),
    stopPath: ({ before }) => t("stopped giving {title}", { title: toText(before.title) }),
    takeOutPerson: ({ about, after }) =>
      after.day
        ? t({
            description: "In a company's history. {day} is a day that had already passed.",
            message: "took {name} out, whose last day was {day}",
            values: { day: toDay(after.day), name: about ?? "" },
          })
        : t("took {name} out", { name: about ?? "" }),
    undoPeopleList: () => t("undid a list"),
  };
}
