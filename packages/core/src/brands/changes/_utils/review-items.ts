import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type StoredChange } from "../../../content-fixes/contract";
import { createdItems } from "./created-items";
import { createdPart } from "./created-parts";
import { type ReviewItem, type ReviewPart } from "./review-item";
import { type ReviewNames } from "./review-names";
import { lessonScreenItems, questionItems, screenItem } from "./review-screens";
import { archivedProducts, foundLines } from "./review-websites";
import { changesLine, readScreen } from "./screen-lines";

const PARTS: ReadonlySet<string> = new Set<ReviewPart>([
  "applicantsKnow",
  "applyUrl",
  "audience",
  "canDo",
  "chapter",
  "color",
  "course",
  "customersKnow",
  "description",
  "example",
  "explorer",
  "highlight",
  "language",
  "lesson",
  "line",
  "name",
  "origin",
  "place",
  "problem",
  "product",
  "question",
  "shelf",
  "source",
  "status",
  "suggestion",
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
    const listed = z.array(z.string());

    return [
      { after: listed.parse(after), before: listed.parse(before), kind: "list", of: "languages" },
    ];
  }

  if (isPlain(before) && isPlain(after)) {
    return [{ after, before, kind: "field", part }];
  }

  const { drawing, hasUnseen, lines } = readScreen({ after, before });
  const changed = lines.filter((line) => changesLine(line));

  return [
    ...changed.map((line) => ({
      after: line.after,
      before: line.before,
      kind: "field" as const,
      part,
    })),
    ...(drawing || hasUnseen || changed.length === 0 ? [{ kind: "unseen" as const }] : []),
  ];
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

const LISTS = { setChapters: "chapters", setCourses: "courses", setLessons: "lessons" } as const;

function releaseItem({
  comparison: { release, whatsNew },
  fromReleaseId,
}: Extract<StoredChange, { op: "moveToRelease" }>): ReviewItem {
  const topics = whatsNew?.skills.map((skill) => skill.name) ?? [];

  return {
    chapter: whatsNew && fromReleaseId ? { title: whatsNew.title, topics } : null,
    kind: "release",
    name: release,
  };
}

function pictureItem(
  change: Extract<StoredChange, { op: "attachPicture" | "detachPicture" }>,
  names: ReviewNames,
): ReviewItem {
  const picture = names.pictures.get(change.mediaAssetId) ?? null;
  const isAttached = change.op === "attachPicture";

  return {
    change: "changed",
    facts: [],
    hasUnseen: false,
    kind: "screen",
    lines: [],
    picture: { after: isAttached ? picture : null, before: isAttached ? null : picture },
    position: (names.screens.get(change.id)?.position ?? 0) + 1,
    was: null,
  };
}

/** Something that stays as it is, told so it's clear what changes. */
function told(words: string | null | undefined, part: ReviewPart | null): ReviewItem[] {
  return words ? [{ after: words, before: words, kind: "field", part }] : [];
}

/** Which screen or question something sits beside, and which lesson a question is about. */
function besideItem(change: StoredChange, names: ReviewNames): ReviewItem[] {
  const row = "row" in change ? change.row : {};

  if (change.model === "Item") {
    const { lessonId } = { lessonId: null, ...row };
    const lesson = typeof lessonId === "string" ? names.titles.get(lessonId) : null;
    return told(lesson ?? names.lessons.get(change.id), "lesson");
  }

  if (!["AnswerExplanation", "TutorFigure", "TutorSharedAnswer"].includes(change.model)) {
    return [];
  }

  const { itemId, stepId } = { itemId: null, stepId: null, ...row };

  const text = [change.id, stepId, itemId]
    .map((id) => (typeof id === "string" ? names.beside.get(id) : null))
    .find(Boolean);

  return [
    ...told(typeof itemId === "string" ? names.lessons.get(itemId) : null, "lesson"),
    ...told(text, null),
  ];
}

/** The new order of a list, by the names in it. */
function orderItems(
  change: Extract<StoredChange, { op: keyof typeof LISTS }>,
  names: ReviewNames,
): ReviewItem[] {
  const toNames = (value: unknown) => idsOf(value).map((id) => names.titles.get(id) ?? "");

  return change.fields.map(({ after, before }) => ({
    after: toNames(after),
    before: toNames(before),
    kind: "list",
    of: LISTS[change.op],
  }));
}

export function toReviewItems(change: StoredChange, names: ReviewNames): ReviewItem[] {
  if (change.op === "hide" || change.op === "show") {
    return change.op === "hide"
      ? [{ change: "hidden", kind: "presence" }]
      : [{ change: "shown", kind: "presence" }, ...told(names.lines.get(change.id), "line")];
  }

  if (change.op === "setChapters" || change.op === "setCourses" || change.op === "setLessons") {
    return orderItems(change, names);
  }

  return [...besideItem(change, names), ...readChange(change, names)];
}

/** One change as a person reads it: no ids, no fields nobody sees, and nothing outside the company. */
function readChange(change: StoredChange, names: ReviewNames): ReviewItem[] {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Every other operation is a list of fields.
  switch (change.op) {
    case "create":
      return createdPart(change, names) ?? createdItems(change.row, names);
    case "remove":
      return [{ change: "removed", kind: "presence" }, ...fieldItems(change, names)];
    case "putBack":
      return [{ change: "restored", kind: "presence" }, ...fieldItems(change, names)];
    case "takeFindings":
      return [{ after: foundLines(change), before: [], kind: "list", of: "products" }];
    case "leaveFindings":
      return [{ after: [], before: foundLines(change), kind: "list", of: "products" }];
    case "archive":
      return [{ change: "archived", kind: "presence" }, ...archivedProducts(change, names)];
    case "restore":
      return [{ change: "restored", kind: "presence" }, ...answerItems(change)];
    case "forget":
      return [{ kind: "forgotten" }];
    case "retire":
      return [
        ...questionItems({ change: "removed", id: change.id, names }),
        ...answerItems(change),
      ];
    case "unretire":
      return questionItems({ change: "restored", id: change.id, names });
    case "setScreens":
      return [
        ...(change.before.screens.length === 0
          ? [{ change: "created" as const, kind: "presence" as const }]
          : []),
        ...lessonScreenItems(change, names),
      ];
    case "rewrite":
      return [{ editedByCompany: change.editId !== null, kind: "rewrite", why: change.why }];
    case "moveToRelease":
      return [releaseItem(change)];
    case "attachPicture":
    case "detachPicture":
      return [pictureItem(change, names)];
    default:
      return fieldItems(change, names);
  }
}

/** What people read after a wrong answer, where a question goes, comes back or is replaced. */
function answerItems(change: StoredChange): ReviewItem[] {
  const answers = ("answers" in change && change.answers) || [];
  const taken = change.op === "retire" ? (change.taken?.answers ?? []) : [];

  return [...answers, ...taken.map(({ text }) => ({ after: null, before: text }))].map(
    ({ after, before }) => ({ after, before, kind: "field", part: null }),
  );
}

type WithFields = Extract<StoredChange, { fields: unknown }>;

type StoredPart<Change> = Change extends unknown
  ? Exclude<keyof Change, "fields" | "id" | "model" | "op">
  : never;

/**
 * What a change of fields stores beside them: only what our server found out, so nothing an approver
 * has to read. A new part doesn't compile until it's here, or told as `answers` and `picture` are.
 */
const FOUND_BY_US = {
  checkItemId: true,
  clip: true,
  detachIds: true,
  editionFamilyId: true,
  editionId: true,
  lessonId: true,
  mintedIds: true,
  parts: true,
  pictures: true,
  replacementId: true,
  restore: true,
  restorePictures: true,
  roots: true,
  row: true,
  sourceFamilyId: true,
  unit: true,
} satisfies Record<Exclude<StoredPart<WithFields>, "answers" | "picture">, true>;

const TOLD_PARTS: ReadonlySet<string> = new Set([
  "answers",
  "fields",
  "id",
  "model",
  "op",
  "picture",
]);

/** Refuses to show a change with a part nobody decided how to tell. */
function assertTold(change: WithFields): void {
  const untold = Object.keys(change).find(
    (part) => !TOLD_PARTS.has(part) && !Object.hasOwn(FOUND_BY_US, part),
  );

  if (untold) {
    throw new Error(`Say how a review tells ${change.model} ${change.op}'s ${untold}.`);
  }
}

/** New words on a map take its drawing away, which said the old ones. */
function losesDrawing(change: WithFields): boolean {
  const picture = "picture" in change ? change.picture : null;
  return Boolean(picture?.before.imageUrl && !picture.after);
}

function fieldItems(change: StoredChange, names: ReviewNames): ReviewItem[] {
  if (!("fields" in change)) {
    return [{ kind: "unseen" }];
  }

  assertTold(change);

  const items = change.fields.flatMap((field): ReviewItem[] => {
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

    if (field.field === "mergedIntoId") {
      const nameOf = (id: unknown) =>
        typeof id === "string" ? (names.titles.get(id) ?? "") : null;

      return [{ into: nameOf(field.after), kind: "merge", was: nameOf(field.before) }];
    }

    // A group's name is kept by language, which isn't what the field says.
    if (change.model === "AcademyShelf") {
      return toFieldItem("shelf", field.before, field.after);
    }

    // A bare name under a lesson's title would read as the lesson's own.
    if (change.model === "Skill" && field.field === "name") {
      return toFieldItem("topic", field.before, field.after);
    }

    return field.field === "productLines"
      ? productLineItems(field.before, field.after, names)
      : toFieldItem(field.field, field.before, field.after);
  });

  return [
    ...items,
    ...answerItems(change),
    ...(losesDrawing(change) ? [{ kind: "unseen" as const }] : []),
  ];
}
