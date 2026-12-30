import { type DraftAskKind } from "@zoonk/db/enums";

/** What the work holds on the company's bill until it's done. The bill gets what it really cost. */
export const ASK_COST_MICROS: Record<DraftAskKind, number> = {
  /** Thirty lines with a page of the product's own words. */
  language: 20_000,
  /** A long page and 24 pictures. */
  page: 200_000,
  /** Three minutes of a recording, looked at twice a second. */
  recording: 300_000,
};

export function toAskWork(askId: string): string {
  return `draft:${askId}`;
}
