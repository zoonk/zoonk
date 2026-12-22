import { type StoredChange } from "../../../content-fixes/contract";

/** What's written again replaces what was there, so there's nothing to go back to. */
const ONE_WAY: ReadonlySet<StoredChange["op"]> = new Set<StoredChange["op"]>([
  "moveToRelease",
  "rewrite",
]);

/** Whether undoing a live change would do anything, for a screen to offer it. */
export function canGoBack(changes: readonly StoredChange[]): boolean {
  return changes.every((change) => !ONE_WAY.has(change.op));
}
