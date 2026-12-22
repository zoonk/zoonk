import { type StoredChange } from "../../../content-fixes/contract";
import { toReviewItems } from "./review-items";
import { type ReviewNames } from "./review-names";
import { changesLine } from "./screen-lines";

export type ChangedWords = { after: string | null; before: string | null };

/** Every text a change replaced, added or took out, in the order a person meets them. */
export function readChangedWords(
  changes: readonly StoredChange[],
  names: ReviewNames,
): ChangedWords[] {
  return changes
    .flatMap((change) => toReviewItems(change, names))
    .flatMap((item) => {
      // A switch has no words of its own; the review says what each side means.
      if (item.kind === "field" && item.part === "paysJobPrep") {
        return [];
      }

      if (item.kind === "field") {
        return [{ after: item.after, before: item.before }];
      }

      return item.kind === "screen" || item.kind === "lesson"
        ? item.lines
            .filter((line) => changesLine(line))
            .map(({ after, before }) => ({ after, before }))
        : [];
    });
}

export type ChangeKind =
  | "archived"
  | "created"
  | "merged"
  | "order"
  | "release"
  | "removed"
  | "restored"
  | "rewrite"
  | "separated";

/** What happened to the thing itself, for a change that says nothing in words. */
export function readChangeKind(
  changes: readonly StoredChange[],
  names: ReviewNames,
): ChangeKind | null {
  const items = changes.flatMap((change) => toReviewItems(change, names));
  const presence = items.find((item) => item.kind === "presence");

  if (presence) {
    return presence.change;
  }

  const merge = items.find((item) => item.kind === "merge");

  if (merge) {
    return merge.into === null ? "separated" : "merged";
  }

  if (items.some((item) => item.kind === "release")) {
    return "release";
  }

  if (items.some((item) => item.kind === "rewrite")) {
    return "rewrite";
  }

  return items.some((item) => item.kind === "list" && item.of !== "languages") ? "order" : null;
}
