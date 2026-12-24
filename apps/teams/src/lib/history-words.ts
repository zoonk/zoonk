import "server-only";
import { getExtracted } from "next-intl/server";
import { getCourseWords } from "./history/course-words";
import { type HistoryEntry, type Said } from "./history/history-entry";
import { getMoneyWords } from "./history/money-words";
import { getPeopleWords } from "./history/people-words";
import { getPracticeWords } from "./history/practice-words";
import { getRequiredWords } from "./history/required-words";

/** What each change says. A kind that none of the five has doesn't compile. */
export async function getHistoryWords() {
  const [t, people, courses, practice, required, money] = await Promise.all([
    getExtracted("history"),
    getPeopleWords(),
    getCourseWords(),
    getPracticeWords(),
    getRequiredWords(),
    getMoneyWords(),
  ]);

  const words: Said<HistoryEntry["kind"]> = {
    ...people,
    ...courses,
    ...practice,
    ...required,
    ...money,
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
