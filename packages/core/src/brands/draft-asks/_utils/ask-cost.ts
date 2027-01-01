import { type DraftAskKind } from "@zoonk/db/enums";

/** What the work holds on the company's bill until it's done. The bill gets what it really cost. */
export const ASK_COST_MICROS: Record<DraftAskKind, number> = {
  /** A map of 80 pages, and a course of as many lessons. */
  course: 150_000,
  /** Thirty lines with a page of the product's own words. */
  language: 20_000,
  /** A long page, its files as they were before and 12 large pictures. */
  lesson: 400_000,
  /** The same with 24 large pictures, which take the place of words. */
  material: 400_000,
  /** Ninety pictures of a recording. */
  recording: 350_000,
};

export function toAskWork(askId: string): string {
  return `draft:${askId}`;
}
