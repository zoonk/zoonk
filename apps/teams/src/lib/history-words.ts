import "server-only";
import { type HistoryKind } from "@zoonk/core/teams/settings/history-kinds";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted, getFormatter } from "next-intl/server";
import { type getHistory } from "./reads";

export type HistoryEntry = Awaited<ReturnType<typeof getHistory>>["entries"][number];

function toText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function toNames(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((name) => typeof name === "string") : [];
}

/** What each change says, from what was kept of it. */
export async function getHistoryWords(locale: SupportedLocale) {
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

  const uses: Readonly<Record<string, string>> = {
    calls: t("practice by phone"),
    chats: t("practice by message"),
    help: t("help in lessons"),
  };

  const words: Record<HistoryKind, (entry: HistoryEntry) => string> = {
    applyPeopleList: ({ after }) =>
      t("added a list: {added} new, {changed} changed, {left} left", {
        added: toText(after.added),
        changed: toText(after.changed),
        left: toText(after.left),
      }),
    approvePeople: ({ after }) => t("let {names} in", { names: format.list(toNames(after.names)) }),
    askOwnerToPay: () => t("asked an owner to add a card"),
    bringBackPerson: ({ about }) => t("brought {name} back", { name: about ?? "" }),
    changeCompanySettings: ({ after }) =>
      t("changed {things}", {
        things: format.list(Object.keys(after).map((key) => fields[key] ?? key)),
      }),
    changeGroupPeople: ({ about }) => t("changed who’s in {team}", { team: about ?? "" }),
    changeNoticeLine: () => t("changed what people are told"),
    changeRole: ({ about, after, before }) =>
      t("changed what {name} does: from “{before}” to “{after}”", {
        after: roles[toText(after.role)] ?? "",
        before: roles[toText(before.role)] ?? "",
        name: about ?? "",
      }),
    declinePeople: ({ before }) =>
      t("said no to {names}", { names: format.list(toNames(before.names)) }),
    inviteAgain: ({ about }) => t("invited {name} again", { name: about ?? "" }),
    makeGroup: ({ about, after }) =>
      t("made a team: {team}", { team: about ?? toText(after.name) }),
    makeJoinLink: ({ after }) =>
      t("made a link for {count} people", { count: toText(after.maxPeople) }),
    markClosed: () => t("closed the company"),
    openAgain: () => t("opened the company again"),
    openCompany: ({ after }) => t("opened {company}", { company: toText(after.name) }),
    ownerByDomain: ({ about, after }) =>
      t("made {name} the owner, by the company’s email", { name: about ?? toText(after.name) }),
    recordPlanChange: ({ after }) =>
      after.plan === "canceled" ? t("canceled the plan") : t("kept the plan"),
    renameGroup: ({ after, before }) =>
      t("renamed a team: “{before}” is “{after}”", {
        after: toText(after.name),
        before: toText(before.name),
      }),
    sendNotice: ({ after }) =>
      t("sent what people are told to {count} people", { count: toText(after.people) }),
    setAiLimit: ({ after }) =>
      after.limitCents === null
        ? t("took the limit off artificial intelligence")
        : t("changed the limit of artificial intelligence"),
    stopJoinLink: () => t("stopped a link"),
    switchUse: ({ after }) => {
      const [[what, isOn] = []] = Object.entries(after);
      const use = uses[what ?? ""] ?? "";
      return isOn ? t("turned on {what}", { what: use }) : t("turned off {what}", { what: use });
    },
    takeOutPerson: ({ about }) => t("took {name} out", { name: about ?? "" }),
    undoPeopleList: () => t("undid a list"),
  };

  /** A person, an AI and whose, or us. */
  const toWho = ({ by, personName, toolName }: HistoryEntry): string => {
    if (by === "zoonk") {
      return "Zoonk";
    }

    return by === "tool" && toolName
      ? t("{tool}, for {name}", { name: personName ?? "", tool: toolName })
      : (personName ?? "");
  };

  return { toWhat: (entry: HistoryEntry) => words[entry.kind](entry), toWho };
}
