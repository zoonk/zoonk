import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { capitalizeFirst } from "@zoonk/utils/string";
import { getExtracted } from "next-intl/server";
import { getCompanyWords } from "./history/company-words";
import { getCourseWords } from "./history/course-words";
import { type HistoryEntry, type Said } from "./history/history-entry";
import { getMoneyWords } from "./history/money-words";
import { getPeopleWords } from "./history/people-words";
import { getPracticeWords } from "./history/practice-words";
import { getRequiredWords } from "./history/required-words";
import { getSourceWords } from "./history/source-words";

/** What each change says, in a language the caller passes, since a file has no page to ask. A kind that none of these has doesn't compile. */
export async function getHistoryWords(locale: SupportedLocale) {
  const [t, company, people, courses, practice, required, money, sources] = await Promise.all([
    getExtracted({ locale, namespace: "history" }),
    getCompanyWords(locale),
    getPeopleWords(locale),
    getCourseWords(locale),
    getPracticeWords(locale),
    getRequiredWords(locale),
    getMoneyWords(locale),
    getSourceWords(locale),
  ]);

  const words: Said<HistoryEntry["kind"]> = {
    ...company,
    ...people,
    ...courses,
    ...practice,
    ...required,
    ...money,
    ...sources,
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

  const columns = [
    t({ description: "Column of a table: the moment of each change.", message: "When" }),
    t({ description: "[by-whom] Column of a table: whoever made each change.", message: "Who" }),
    t({ description: "Column of a table: what each change was.", message: "What" }),
  ];

  const toWhat = (entry: HistoryEntry) => capitalizeFirst(words[entry.kind](entry));

  return { columns, toWhat, toWho };
}
