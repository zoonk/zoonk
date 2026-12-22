import "server-only";
import { isDeepStrictEqual } from "node:util";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type StoredChange } from "../../../content-fixes/contract";
import { createdItems } from "./created-items";
import { type ReviewNames, type ReviewPicture } from "./review-names";
import { type ReviewLine, changesLine, toReviewLines } from "./screen-lines";

/** What a changed text is, for a screen to name in the reader's language. */
export type ReviewPart =
  | "applyUrl"
  | "audience"
  | "canDo"
  | "color"
  | "description"
  | "example"
  | "explorer"
  | "language"
  | "name"
  | "origin"
  | "place"
  | "product"
  | "question"
  | "status"
  | "team"
  | "title"
  | "topic"
  | "website";

export type ReviewItem =
  | { after: string | null; before: string | null; kind: "field"; part: ReviewPart | null }
  | {
      after: string[];
      before: string[];
      kind: "list";
      of: "chapters" | "languages" | "lessons" | "products";
    }
  | {
      change: "added" | "changed" | "removed";
      /** Something changes that no line or picture shows, such as how an activity works. */
      hasUnseen: boolean;
      kind: "screen";
      lines: ReviewLine[];
      picture: { after: ReviewPicture | null; before: ReviewPicture | null };
      /** From 1, in the lesson as it will be, or as it was for a removed one. */
      position: number;
    }
  | { change: "archived" | "created" | "removed" | "restored"; kind: "presence" }
  | {
      description: string | null;
      kind: "outline";
      lessons: { canDo: string | null; description: string; title: string }[];
      title: string | null;
    };

const PARTS: ReadonlySet<string> = new Set<ReviewPart>([
  "applyUrl",
  "audience",
  "canDo",
  "color",
  "description",
  "example",
  "explorer",
  "language",
  "name",
  "origin",
  "place",
  "product",
  "question",
  "status",
  "team",
  "title",
  "topic",
  "website",
]);

function isPart(field: string): field is ReviewPart {
  return PARTS.has(field);
}

function isPlain(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function toFieldItem(field: string, before: unknown, after: unknown): ReviewItem[] {
  const part = isPart(field) ? field : null;

  if (field === "languages") {
    const [was, is] = [z.array(z.string()).parse(before), z.array(z.string()).parse(after)];
    return [{ after: is, before: was, kind: "list", of: "languages" }];
  }

  if (isPlain(before) && isPlain(after)) {
    return [{ after, before, kind: "field", part }];
  }

  return toReviewLines({ after, before })
    .filter((line) => changesLine(line))
    .map((line) => ({ after: line.after, before: line.before, kind: "field", part }));
}

function screenItem({
  after,
  before,
  names,
  pictures,
  position,
}: {
  after: unknown;
  before: unknown;
  names: ReviewNames;
  pictures: { after: string | null; before: string | null };
  position: number;
}): ReviewItem {
  const pictureOf = (id: string | null) => (id ? (names.pictures.get(id) ?? null) : null);
  const kept = before === null ? "added" : "changed";
  const lines = toReviewLines({ after, before });

  return {
    change: after === null ? "removed" : kept,
    hasUnseen: !isDeepStrictEqual(before, after) && !lines.some((line) => changesLine(line)),
    kind: "screen",
    lines,
    picture: { after: pictureOf(pictures.after), before: pictureOf(pictures.before) },
    position,
  };
}

function lineOf(value: unknown): { line: string; productId: string }[] {
  return (Array.isArray(value) ? value : []).flatMap((entry) =>
    isJsonObject(entry) && typeof entry.line === "string" && typeof entry.productId === "string"
      ? [{ line: entry.line, productId: entry.productId }]
      : [],
  );
}

/** Each product's line, told by its name, and the order when only that changed. */
function productLineItems(before: unknown, after: unknown, names: ReviewNames): ReviewItem[] {
  const [was, is] = [lineOf(before), lineOf(after)];
  const nameOf = ({ productId }: { productId: string }) => names.titles.get(productId) ?? "";
  const reads = (lines: typeof was) => lines.map((entry) => `${nameOf(entry)}: ${entry.line}`);
  return [{ after: reads(is), before: reads(was), kind: "list", of: "products" }];
}

function idsOf(value: unknown): string[] {
  return (Array.isArray(value) ? value : []).flatMap((entry) => {
    if (typeof entry === "string") {
      return [entry];
    }

    return isJsonObject(entry) && typeof entry.chapterId === "string" ? [entry.chapterId] : [];
  });
}

type ScreensChange = Extract<StoredChange, { op: "setScreens" }>;

function lessonScreenItems(change: ScreensChange, names: ReviewNames): ReviewItem[] {
  const kept = change.proposal?.screens.map((entry) => ("id" in entry ? entry.id : null)) ?? [];
  const old = new Map(change.before.screens.map((screen) => [screen.id, screen]));

  const shown = change.after.screens.flatMap((screen, index) => {
    // An undo builds every screen again, so each is compared with the one it takes the place of.
    const previousId = change.proposal ? kept[index] : change.before.screens[index]?.id;
    const previous = previousId ? old.get(previousId) : undefined;

    const item = screenItem({
      after: screen.content,
      before: previous?.content ?? null,
      names,
      pictures: { after: screen.mediaAssetId, before: previous?.mediaAssetId ?? null },
      position: index + 1,
    });

    const stays =
      previous !== undefined &&
      previous.mediaAssetId === screen.mediaAssetId &&
      isDeepStrictEqual(previous.content, screen.content);

    return stays ? [] : [item];
  });

  const removed = change.proposal
    ? change.before.screens.filter((screen) => !kept.includes(screen.id))
    : change.before.screens.slice(change.after.screens.length);

  return [
    ...shown,
    ...removed.map((screen) =>
      screenItem({
        after: null,
        before: screen.content,
        names,
        pictures: { after: null, before: screen.mediaAssetId },
        position: screen.position + 1,
      }),
    ),
  ];
}

/** One change as a person reads it: no ids, no fields nobody sees, and nothing outside the company. */
export function toReviewItems(change: StoredChange, names: ReviewNames): ReviewItem[] {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Every other operation is a list of fields.
  switch (change.op) {
    case "create":
      return createdItems(change.row, names);
    case "archive":
      return [{ change: "archived", kind: "presence" }];
    case "restore":
      return [{ change: "restored", kind: "presence" }];
    case "retire":
      return [{ change: "removed", kind: "presence" }];
    case "unretire":
      return [{ change: "restored", kind: "presence" }];
    case "setScreens":
      return lessonScreenItems(change, names);
    case "setChapters":
    case "setLessons":
      return change.fields.map((field) => ({
        after: idsOf(field.after).map((id) => names.titles.get(id) ?? ""),
        before: idsOf(field.before).map((id) => names.titles.get(id) ?? ""),
        kind: "list" as const,
        of: change.op === "setChapters" ? ("chapters" as const) : ("lessons" as const),
      }));
    case "attachPicture":
    case "detachPicture": {
      const picture = names.pictures.get(change.mediaAssetId) ?? null;
      const isAttached = change.op === "attachPicture";

      return [
        {
          change: "changed",
          hasUnseen: false,
          kind: "screen",
          lines: [],
          picture: { after: isAttached ? picture : null, before: isAttached ? null : picture },
          position: (names.screens.get(change.id)?.position ?? 0) + 1,
        },
      ];
    }
    default:
      return fieldItems(change, names);
  }
}

function fieldItems(change: StoredChange, names: ReviewNames): ReviewItem[] {
  if (!("fields" in change)) {
    return [];
  }

  return change.fields.flatMap((field): ReviewItem[] => {
    if (change.model === "Step" || change.model === "Item") {
      const screen = names.screens.get(change.id);
      const pictureId = screen?.mediaAssetId ?? null;

      return [
        screenItem({
          after: field.after,
          before: field.before,
          names,
          pictures: { after: pictureId, before: pictureId },
          position: (screen?.position ?? 0) + 1,
        }),
      ];
    }

    return field.field === "productLines"
      ? productLineItems(field.before, field.after, names)
      : toFieldItem(field.field, field.before, field.after);
  });
}
