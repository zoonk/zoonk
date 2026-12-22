import "server-only";
import { isDeepStrictEqual } from "node:util";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type StoredChange } from "../../../content-fixes/contract";
import { createdItems } from "./created-items";
import { type ReviewNames, type ReviewPicture } from "./review-names";
import { type ReviewLine, changesLine, readScreen } from "./screen-lines";

/** What a changed text is, for a screen to name in the reader's language. */
export type ReviewPart =
  | "applyUrl"
  | "audience"
  | "canDo"
  | "chapter"
  | "color"
  | "course"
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
      /** Where it was, when it moves among the screens that stay. */
      was: number | null;
    }
  /** The lesson's map of ideas, or the words and sentences it teaches. */
  | { hasUnseen: boolean; kind: "lesson"; lines: ReviewLine[]; of: "ideas" | "words" }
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
  "chapter",
  "color",
  "course",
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

  return readScreen({ after, before })
    .lines.filter((line) => changesLine(line))
    .map((line) => ({ after: line.after, before: line.before, kind: "field", part }));
}

function screenItem({
  after,
  before,
  names,
  pictures,
  position,
  was = null,
}: {
  after: unknown;
  before: unknown;
  names: ReviewNames;
  pictures: { after: string | null; before: string | null };
  position: number;
  was?: number | null;
}): Extract<ReviewItem, { kind: "screen" }> {
  const pictureOf = (id: string | null) => (id ? (names.pictures.get(id) ?? null) : null);
  const kept = before === null ? "added" : "changed";
  const { hasUnseen, lines } = readScreen({ after, before });

  return {
    change: after === null ? "removed" : kept,
    hasUnseen,
    kind: "screen",
    lines,
    picture: { after: pictureOf(pictures.after), before: pictureOf(pictures.before) },
    position,
    was,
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
type SnapshotScreen = ScreensChange["after"]["screens"][number];

/** What a screen shows beside its words and picture: its source, its options' pictures and its marks. */
function extrasOf({ marks, optionPictures, sourceId, sourcePage }: SnapshotScreen) {
  return { marks, optionPictures, sourceId, sourcePage };
}

const NO_EXTRAS = { marks: null, optionPictures: [], sourceId: null, sourcePage: null };

/** Each kept screen's old position, when its place among the kept ones isn't the one it had. */
function findMoved(kept: readonly SnapshotScreen[]): Map<string, number> {
  const before = kept.toSorted((left, right) => left.position - right.position);

  return new Map(
    kept.flatMap((screen, index) =>
      before[index]?.id === screen.id ? [] : [[screen.id, screen.position + 1] as const],
    ),
  );
}

function byId(rows: readonly { id: string }[]) {
  return Object.fromEntries(rows.map(({ id, ...row }) => [id, row]));
}

/** What a lesson keeps beside its screens, told whenever any of it changes. */
function lessonPartItems({ after, before }: ScreensChange): ReviewItem[] {
  const parts = [
    { after: after.summary, before: before.summary, of: "ideas" as const },
    { after: byId(after.words), before: byId(before.words), of: "words" as const },
    { after: byId(after.sentences), before: byId(before.sentences), of: "words" as const },
  ];

  return parts.flatMap(({ of, ...part }) => {
    if (isDeepStrictEqual(part.after, part.before)) {
      return [];
    }

    const { hasUnseen, lines } = readScreen(part);
    const changed = lines.filter((line) => changesLine(line));
    return [{ hasUnseen: hasUnseen || changed.length === 0, kind: "lesson", lines: changed, of }];
  });
}

function lessonScreenItems(change: ScreensChange, names: ReviewNames): ReviewItem[] {
  const old = new Map(change.before.screens.map((screen) => [screen.id, screen]));

  // An undo builds every screen again, so each is compared with the one it takes the place of.
  const previous = change.after.screens.map((_, index) => {
    const entry = change.proposal?.screens[index];
    const proposedId = entry && "id" in entry ? entry.id : null;
    const id = change.proposal ? proposedId : change.before.screens[index]?.id;
    return id ? (old.get(id) ?? null) : null;
  });

  const kept = previous.filter((screen) => screen !== null);
  const keptIds = new Set(kept.map((screen) => screen.id));
  const moved = findMoved(kept);

  const shown = change.after.screens.flatMap((screen, index) => {
    const from = previous[index] ?? null;

    const item = screenItem({
      after: screen.content,
      before: from?.content ?? null,
      names,
      pictures: { after: screen.mediaAssetId, before: from?.mediaAssetId ?? null },
      position: index + 1,
      was: from ? (moved.get(from.id) ?? null) : null,
    });

    const extras = from ? extrasOf(from) : NO_EXTRAS;
    const changesExtras = !isDeepStrictEqual(extras, extrasOf(screen));

    const stays =
      from !== null &&
      item.was === null &&
      !changesExtras &&
      from.mediaAssetId === screen.mediaAssetId &&
      isDeepStrictEqual(from.content, screen.content);

    return stays ? [] : [{ ...item, hasUnseen: item.hasUnseen || changesExtras }];
  });

  return [
    ...shown,
    ...lessonPartItems(change),
    ...change.before.screens
      .filter((screen) => !keptIds.has(screen.id))
      .map((screen) =>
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
          was: null,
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
