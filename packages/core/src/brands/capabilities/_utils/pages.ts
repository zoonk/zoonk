import { z } from "zod";
import { LIST_PAGE_SIZE, getPageOffset } from "../../_utils/list-page";

const MAX_PAGE = 10_000;

export const pageSchema = z.int().min(1).max(MAX_PAGE).default(1);

export const nextPageSchema = z
  .int()
  .nullable()
  .meta({ description: "The next `page` to ask for; null when this is all" });

export function readPage(page: number): { limit: number; offset: number } {
  return { limit: LIST_PAGE_SIZE + 1, offset: getPageOffset(page) };
}

/** One row past the page says there's more. */
export function toPage<Row>(
  rows: readonly Row[],
  page: number,
): { nextPage: number | null; rows: Row[] } {
  return {
    nextPage: rows.length > LIST_PAGE_SIZE ? page + 1 : null,
    rows: rows.slice(0, LIST_PAGE_SIZE),
  };
}

export function toNextPage({ page, pages }: { page: number; pages: number }): number | null {
  return page < pages ? page + 1 : null;
}
