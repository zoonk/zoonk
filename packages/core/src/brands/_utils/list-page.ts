/** Rows on one page of a dashboard list. */
export const LIST_PAGE_SIZE = 25;

/** A page number from an address is a claim: anything but a whole one from 1 is the first. */
export function toListPage(page: number | undefined): number {
  return page !== undefined && Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function getPageOffset(page: number): number {
  return (page - 1) * LIST_PAGE_SIZE;
}

export function countPages(total: number): number {
  return Math.max(1, Math.ceil(total / LIST_PAGE_SIZE));
}
