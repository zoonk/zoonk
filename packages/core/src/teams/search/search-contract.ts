import { searchByWords } from "@zoonk/utils/word-search";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { listLawSubjects } from "../library/law-words";

const MAX_SEARCH = 80;

/** Of each kind, so a common word in one never pushes out the rest. */
const MOST = 5;

export const searchInput = z.strictObject({ search: z.string().trim().min(1).max(MAX_SEARCH) });

/** By their name, and a law's course also by what it's about: "hygiene" finds "Handling food". */
export function pickTitled<Row extends { cardId?: string | null; title: string }>(
  rows: readonly Row[],
  search: string,
): Row[] {
  const titled = searchByWords(rows, { search, toText: ({ title }) => title });
  const subjects = new Set(listLawSubjects(search));

  const meant = rows.filter(({ cardId }) => {
    const card = cardId ? findLawCard(cardId) : null;
    return card !== null && subjects.has(card.subject);
  });

  return [...new Set([...titled, ...meant])].slice(0, MOST);
}

export function pickFew<Row>(rows: readonly Row[]): Row[] {
  return rows.slice(0, MOST);
}
