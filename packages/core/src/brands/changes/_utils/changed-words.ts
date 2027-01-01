import { isDeepStrictEqual } from "node:util";
import { type StoredChange } from "../../../content-fixes/contract";
import { type ReviewItem, type ReviewPart } from "./review-item";
import { toReviewItems } from "./review-items";
import { type ReviewNames } from "./review-names";
import { changesLine } from "./screen-lines";

export type ChangedWords = { after: string | null; before: string | null };

/** Fields whose new text says what changed. Any other, such as a link, means nothing without its name. */
const TEXT_PARTS: ReadonlySet<ReviewPart | null> = new Set([
  "brandTopic",
  "canDo",
  "description",
  "example",
  "line",
  "name",
  "question",
  "title",
  null,
]);

/** Every text a change replaced, added or took out, in the order a person meets them. */
export function readChangedWords(
  changes: readonly StoredChange[],
  names: ReviewNames,
): ChangedWords[] {
  return changes
    .flatMap((change) => toReviewItems(change, names))
    .flatMap((item) => {
      if (item.kind === "field") {
        return TEXT_PARTS.has(item.part) && item.after !== item.before
          ? [{ after: item.after, before: item.before }]
          : [];
      }

      return item.kind === "screen" || item.kind === "lesson"
        ? item.lines
            .filter((line) => changesLine(line))
            .map(({ after, before }) => ({ after, before }))
        : [];
    });
}

export type ChangedSetting = { part: ReviewPart; value: string | null };

/** The first thing it changed that isn't a text, such as whether a job is open. */
export function readChangedSetting(
  changes: readonly StoredChange[],
  names: ReviewNames,
): ChangedSetting | null {
  const [setting] = changes
    .flatMap((change) => toReviewItems(change, names))
    .flatMap((item) =>
      item.kind === "field" && item.after !== item.before && item.part && !TEXT_PARTS.has(item.part)
        ? [{ part: item.part, value: item.after }]
        : [],
    );

  return setting ?? null;
}

export type ChangeKind =
  | "archived"
  | "created"
  | "hidden"
  | "highlight"
  | "links"
  | "look"
  | "merged"
  | "order"
  | "picture"
  | "release"
  | "removed"
  | "restored"
  | "rewrite"
  | "screen"
  | "separated"
  | "shown"
  | "source";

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

  if (items.some((item) => item.kind === "cover" || item.kind === "picture")) {
    return "picture";
  }

  if (items.some((item) => item.kind === "look")) {
    return "look";
  }

  if (items.some((item) => item.kind === "release")) {
    return "release";
  }

  if (items.some((item) => item.kind === "rewrite")) {
    return "rewrite";
  }

  if (items.some((item) => item.kind === "list" && item.of === "links")) {
    return "links";
  }

  if (
    items.some(
      (item) =>
        (item.kind === "list" && item.of !== "languages") ||
        (item.kind === "screen" && item.was !== null),
    )
  ) {
    return "order";
  }

  return readScreenKind(items.filter((item) => item.kind === "screen"));
}

const FACT_KINDS = {
  alt: "picture",
  drawing: "picture",
  highlight: "highlight",
  source: "source",
} as const;

/** Whether screens only joined or left, or what changed on one beside its words. */
function readScreenKind(
  screens: readonly Extract<ReviewItem, { kind: "screen" }>[],
): "created" | "highlight" | "picture" | "removed" | "screen" | "source" | null {
  const [change, ...others] = new Set(screens.map((screen) => screen.change));

  if (others.length === 0 && (change === "added" || change === "removed")) {
    return change === "added" ? "created" : "removed";
  }

  if (
    screens.some(({ optionPictures, picture }) =>
      [picture, ...optionPictures].some(({ after, before }) => after?.url !== before?.url),
    )
  ) {
    return "picture";
  }

  if (
    screens.some(({ button, figure }) =>
      [button, figure].some(({ after, before }) => !isDeepStrictEqual(after, before)),
    )
  ) {
    return "screen";
  }

  const [fact] = screens.flatMap(({ facts }) => facts);

  if (fact) {
    return FACT_KINDS[fact.part];
  }

  return screens.some(({ hasUnseen }) => hasUnseen) ? "screen" : null;
}
