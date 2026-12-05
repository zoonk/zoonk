import { type Html } from "./html";

/**
 * One part of an output, such as a lesson screen. A and B line up by `key` when a renderer gives
 * one (a CEFR level, say), otherwise by position.
 */
export type Section = { body: Html; key?: string; label: string };

export type CaseHeader = { facts: string[]; note?: Html; title: string };

/** How one task's output is drawn for a reader: the case on top, then the output part by part. */
export type OutputRenderer = {
  header?: (input: Record<string, unknown>) => CaseHeader;
  /** What the case asked for at each position, shown once above both sides. */
  rowNotes?: (input: Record<string, unknown>) => (Html | null)[];
  sections: (args: { input: Record<string, unknown>; output: string }) => Section[];
};
