import { type PathRow } from "@zoonk/core/schools/paths/path-contract";

/**
 * What a teacher changed in the paths of a page, so looking at a lesson and coming back loses nothing. It stays in this
 * page's memory, and counts only while the page proposes what it did when they began.
 */
const kept = new Map<string, PathRow[]>();

const keyOf = (proposed: readonly PathRow[]) => JSON.stringify(proposed);

export const keepPathDraft = (proposed: readonly PathRow[], rows: PathRow[]) =>
  kept.set(keyOf(proposed), rows);

export const readPathDraft = (proposed: readonly PathRow[]) => kept.get(keyOf(proposed)) ?? null;

export const dropPathDrafts = () => kept.clear();
