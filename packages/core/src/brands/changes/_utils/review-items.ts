import "server-only";
import { type ContentFixUnit, prisma } from "@zoonk/db";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { type StoredChange } from "../../../content-fixes/contract";
import { type ReviewLine, changesLine, toReviewLines } from "./screen-lines";

/** What a changed text is, for a screen to name in the reader's language. */
export type ReviewPart =
  | "applyUrl"
  | "color"
  | "description"
  | "example"
  | "explorer"
  | "languages"
  | "name"
  | "place"
  | "question"
  | "status"
  | "team"
  | "title"
  | "topic"
  | "website";

export type ReviewItem =
  | { after: string | null; before: string | null; kind: "field"; part: ReviewPart | null }
  | { after: string[]; before: string[]; kind: "list"; of: "chapters" | "lessons" | "products" }
  | {
      change: "added" | "changed" | "removed";
      kind: "screen";
      lines: ReviewLine[];
      picture: { after: ReviewPicture | null; before: ReviewPicture | null };
      /** From 1, in the lesson as it will be, or as it was for a removed one. */
      position: number;
    }
  | { change: "archived" | "created" | "removed" | "restored"; kind: "presence" }
  | { kind: "outline"; lessons: string[]; title: string };

export type ReviewPicture = { alt: string | null; url: string };

export type ReviewNames = {
  pictures: ReadonlyMap<string, ReviewPicture>;
  screens: ReadonlyMap<string, { mediaAssetId: string | null; position: number }>;
  titles: ReadonlyMap<string, string>;
};

const PARTS: ReadonlySet<string> = new Set<ReviewPart>([
  "applyUrl",
  "color",
  "description",
  "example",
  "explorer",
  "languages",
  "name",
  "place",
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

  return {
    change: after === null ? "removed" : kept,
    kind: "screen",
    lines: toReviewLines({ after, before }),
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
      item.kind === "screen" &&
      !item.lines.some((line) => changesLine(line));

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

function outlineOf(chapter: unknown): ReviewItem[] {
  if (!isJsonObject(chapter) || typeof chapter.title !== "string") {
    return [];
  }

  const lessons = Array.isArray(chapter.lessons) ? chapter.lessons : [];

  return [
    {
      kind: "outline",
      lessons: lessons.flatMap((lesson) =>
        isJsonObject(lesson) && typeof lesson.title === "string" ? [lesson.title] : [],
      ),
      title: chapter.title,
    },
  ];
}

const CREATED_FIELDS = ["description", "website", "url", "applyUrl", "place", "team"];

function createdItems(row: unknown): ReviewItem[] {
  if (!isJsonObject(row)) {
    return [];
  }

  const fields = CREATED_FIELDS.flatMap((field) =>
    typeof row[field] === "string"
      ? toFieldItem(field === "url" ? "website" : field, null, row[field])
      : [],
  );

  const chapters = Array.isArray(row.chapters) ? row.chapters : [row.lessons ? row : null];

  return [
    { change: "created", kind: "presence" },
    ...fields,
    ...chapters.flatMap((chapter) => outlineOf(chapter)),
  ];
}

/** One change as a person reads it: no ids, no fields nobody sees, and nothing outside the company. */
export function toReviewItems(change: StoredChange, names: ReviewNames): ReviewItem[] {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Every other operation is a list of fields.
  switch (change.op) {
    case "create":
      return createdItems(change.row);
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

/** Every name and picture the changes refer to, read among the company's own rows only. */
export async function loadReviewNames({
  changes,
  organizationId,
  units,
}: {
  changes: readonly StoredChange[];
  organizationId: string;
  units: readonly { unit: ContentFixUnit; unitId: string }[];
}): Promise<ReviewNames> {
  const ids = [
    ...new Set([
      ...units.map(({ unitId }) => unitId),
      ...collectJsonStrings(changes).filter((text) => isUuid(text)),
    ]),
  ];

  const where = { id: { in: ids } };
  const own = { ...where, organizationId };

  const [courses, chapters, lessons, products, documents, openings, steps, pictures] =
    await Promise.all([
      prisma.course.findMany({ select: { id: true, title: true }, where: own }),
      prisma.chapter.findMany({ select: { id: true, title: true }, where: own }),
      prisma.lesson.findMany({ select: { id: true, title: true }, where: own }),
      prisma.product.findMany({ select: { id: true, name: true }, where: own }),
      prisma.brandDocument.findMany({ select: { id: true, title: true }, where: own }),
      prisma.brandOpening.findMany({ select: { id: true, title: true }, where: own }),
      prisma.step.findMany({
        select: { id: true, mediaAssetId: true, position: true },
        where: { ...where, lesson: { organizationId } },
      }),
      prisma.mediaAsset.findMany({ select: { alt: true, id: true, url: true }, where }),
    ]);

  const stepPictures = steps.flatMap((step) => step.mediaAssetId ?? []);

  const shown =
    stepPictures.length > 0
      ? await prisma.mediaAsset.findMany({
          select: { alt: true, id: true, url: true },
          where: { id: { in: stepPictures } },
        })
      : [];

  return {
    pictures: new Map([...pictures, ...shown].map(({ alt, id, url }) => [id, { alt, url }])),
    screens: new Map(steps.map(({ id, ...step }) => [id, step])),
    titles: new Map([
      ...[...courses, ...chapters, ...lessons, ...documents, ...openings].map(
        (row): [string, string] => [row.id, row.title],
      ),
      ...products.map((row): [string, string] => [row.id, row.name]),
    ]),
  };
}
