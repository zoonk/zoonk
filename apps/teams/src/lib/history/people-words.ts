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

type Names = Readonly<Record<string, string>>;

/** What somebody is there, as a line names it. */
async function getRoleNames(locale: SupportedLocale): Promise<Names> {
  const t = await getExtracted({ locale, namespace: "history" });

  return {
    learns: t({
      description:
        "A role, in the middle of a line of a company's history, as in “from “learns” to “writes””: they only learn there.",
      message: "learns",
    }),
    owns: t({
      description: "A role, in the middle of a line of a company's history: they own the company.",
      message: "owns it",
    }),
    runs: t({
      description: "A role, in the middle of a line of a company's history: they run its training.",
      message: "runs it",
    }),
    writes: t({
      description:
        "A role, in the middle of a line of a company's history: they write its courses.",
      message: "writes",
    }),
  };
}

/** The parts of a company's page, as a line names them. */
async function getFieldNames(locale: SupportedLocale): Promise<Names> {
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

/** What a list did, and what somebody said about a new person. */
async function getListAndAnswerWords(
  locale: SupportedLocale,
): Promise<Said<"answerForWhoTheyLead" | "applyPeopleList">> {
  const [t, format] = await Promise.all([
    getExtracted({ locale, namespace: "history" }),
    getFormatter({ locale }),
  ]);

  return {
    answerForWhoTheyLead: ({ about, after }) =>
      after.answer === "yes"
        ? t({
            description:
              "A line of a company's history, in the past: asked if a new person is ready, somebody said yes. {title} is the question.",
            message: "ticked “{title}” for {name}",
            values: { name: about ?? "", title: toText(after.title) },
          })
        : t({
            description:
              "A line of a company's history, in the past: asked if a new person is ready, somebody said not yet. {title} is the question.",
            message: "put “{title}” off for {name}",
            values: { name: about ?? "", title: toText(after.title) },
          }),
    applyPeopleList: ({ after }) => {
      const [added, changed, left] = [after.added, after.changed, after.left].map(Number);

      const parts = [
        added
          ? t({
              description:
                "[list-did] In a company's history, after “added a list”: how many people the list added.",
              message: "{count, number} new",
              values: { count: added },
            })
          : null,
        changed
          ? t({
              description:
                "[list-did] In a company's history, after “added a list”: how many people the list changed.",
              message: "{count, number} changed",
              values: { count: changed },
            })
          : null,
        left
          ? t({
              description:
                "In a company's history, after “added a list”: how many people left the company. Never how many remain.",
              message: "{count, number} left",
              values: { count: left },
            })
          : null,
      ].filter((part) => part !== null);

      return t("added a list: {what}", { what: format.list(parts, { type: "unit" }) });
    },
  };
}

/** The company, its people and its teams. */
export async function getPeopleWords(locale: SupportedLocale): Promise<Said<Kind>> {
  const [t, format, fields, listAndAnswers, roles] = await Promise.all([
    getExtracted({ locale, namespace: "history" }),
    getFormatter({ locale }),
    getFieldNames(locale),
    getListAndAnswerWords(locale),
    getRoleNames(locale),
  ]);

  const toDay = (day: unknown) =>
    formatIsoDate({ isoDate: toText(day), locale, role: "sentence", today: toText(day) });

  const toWho = ({ people, who }: HistoryEntry["after"]) => {
    const names = toNames(who);

    return names.length > 0
      ? format.list(names)
      : t("{count, plural, one {# person} other {# people}}", { count: Number(toText(people)) });
  };

  return {
    ...listAndAnswers,
    approvePeople: ({ after }) =>
      t({
        description:
          "A line of a company's history, in the past: somebody said yes to people who asked to join.",
        message: "let {names} in",
        values: { names: format.list(toNames(after.names)) },
      }),
    bringBackPerson: ({ about }) => t("brought {name} back", { name: about ?? "" }),
    changeBuddy: ({ about, after }) =>
      after.buddy
        ? t("made {buddy} the buddy of {name}", { buddy: toText(after.buddy), name: about ?? "" })
        : t("said {name} has no buddy", { name: about ?? "" }),
    changeCompanySettings: ({ after }) =>
      t({
        description:
          "[changed-facts] In a company's history, after somebody's name. {things} lists facts, such as the city and the color.",
        message: "changed {things}",
        values: { things: format.list(Object.keys(after).map((key) => fields[key] ?? key)) },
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
        into
          ? t({
              description:
                "A line of a company's history, in the past: somebody added people to a team.",
              message: "put {who} in {team}",
              values: { team: into, who: came },
            })
          : null,
        outOf
          ? t({
              description:
                "[person-out] In a company's history, after somebody's name. {who} is a person or several.",
              message: "took {who} out of {team}",
              values: { team: outOf, who: went },
            })
          : null,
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
    changePath: ({ after }) =>
      t({
        description:
          "[changed-month] In a company's history, after somebody's name. {title} is the plan of a new person's first month.",
        message: "changed {title}",
        values: { title: toText(after.title) },
      }),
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
