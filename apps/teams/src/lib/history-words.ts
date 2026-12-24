import "server-only";
import { type HistoryKind } from "@zoonk/core/teams/settings/history-kinds";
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
export async function getHistoryWords() {
  const [t, format] = await Promise.all([getExtracted("history"), getFormatter()]);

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

  const words: Record<HistoryKind, (entry: HistoryEntry) => string> = {
    applyPeopleList: ({ after }) =>
      t("added a list: {added} new, {changed} changed, {left} left", {
        added: toText(after.added),
        changed: toText(after.changed),
        left: toText(after.left),
      }),
    approvePeople: ({ after }) => t("let {names} in", { names: format.list(toNames(after.names)) }),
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
    openCompany: ({ after }) => t("opened {company}", { company: toText(after.name) }),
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
