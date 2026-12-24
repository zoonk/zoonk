import { searchByWords } from "@zoonk/utils/word-search";
import { z } from "zod";

const MAX_SEARCH = 80;

/** Of each kind, so a common word in one never pushes out the rest. */
const MOST = 5;

export const searchInput = z.strictObject({ search: z.string().trim().min(1).max(MAX_SEARCH) });

/** The few of one kind somebody typed the name of. */
export function pickTitled<Row extends { title: string }>(
  rows: readonly Row[],
  search: string,
): Row[] {
  return searchByWords(rows, { search, toText: ({ title }) => title }).slice(0, MOST);
}

export function pickFew<Row>(rows: readonly Row[]): Row[] {
  return rows.slice(0, MOST);
}
