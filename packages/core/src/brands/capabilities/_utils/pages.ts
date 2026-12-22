import { z } from "zod";

const PAGE_SIZE = 50;

export const afterSchema = z
  .string()
  .regex(/^\d{1,6}$/u)
  .optional()
  .meta({ description: "The `next` of the page before, for the one after it" });

export const nextSchema = z
  .string()
  .nullable()
  .meta({ description: "Send it as `after` for more; null when this is all" });

export function readPage(after: string | undefined): { skip: number; take: number } {
  return { skip: Number(after ?? 0), take: PAGE_SIZE + 1 };
}

/** One row past the page says there's more. */
export function toPage<Row>(
  rows: readonly Row[],
  after: string | undefined,
): { next: string | null; rows: Row[] } {
  const next = rows.length > PAGE_SIZE ? String(Number(after ?? 0) + PAGE_SIZE) : null;
  return { next, rows: rows.slice(0, PAGE_SIZE) };
}
