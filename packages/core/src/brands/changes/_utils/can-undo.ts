import { type StoredChange } from "../../../content-fixes/contract";

/** What was there is replaced or was never the company's to read, so there's nothing to go back to. */
const ONE_WAY: ReadonlySet<StoredChange["op"]> = new Set<StoredChange["op"]>([
  "forget",
  "moveToRelease",
  "rewrite",
]);

/** Whether undoing a live change would do anything, for a screen to offer it. */
export function canGoBack(changes: readonly StoredChange[]): boolean {
  return changes.every((change) => !ONE_WAY.has(change.op));
}
