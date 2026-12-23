import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type StoredChange } from "../../../content-fixes/contract";
import { createdItems } from "./created-items";
import { type ReviewItem, type ReviewPart } from "./review-item";
import { type ReviewNames } from "./review-names";
import { lessonScreenItems, questionItems, screenItem } from "./review-screens";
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
  "name",
  "origin",
  "place",
  "problem",
  "product",
  "question",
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

  const { hasUnseen, lines } = readScreen({ after, before });
  const changed = lines.filter((line) => changesLine(line));

  return [
    ...changed.map((line) => ({
      after: line.after,
      before: line.before,
      kind: "field" as const,
      part,
    })),
    ...(hasUnseen || changed.length === 0 ? [{ kind: "unseen" as const }] : []),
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

/** Everyone reads a problem on the company's page, and only the team one in the dashboard. */
function toReaders(onPage: unknown): "public" | "team" {
  return onPage ? "public" : "team";
}

function said(after: string, part: ReviewPart | null = null): ReviewItem {
  return { after, before: null, kind: "field", part };
}

/** Something added beside a lesson's screens; null for what has a title of its own. */
function createdPart(
  change: Extract<StoredChange, { op: "create" }>,
  names: ReviewNames,
): ReviewItem[] | null {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Everything else is told by its fields.
  switch (change.model) {
    case "AnswerExplanation":
      return [
        { change: "created", kind: "presence" },
        said(change.row.answer),
        said(change.row.explanation),
      ];
    case "TutorSharedAnswer":
      return [
        { change: "created", kind: "presence" },
        said(change.row.suggestion, "suggestion"),
        said(change.row.answer),
      ];
    case "Item":
      return [
        { change: "created", kind: "presence" },
        screenItem({
          after: change.row.content,
          before: null,
          names,
          pictures: { after: null, before: null },
          position: 1,
        }),
      ];
    default:
      return null;
  }
}

/** Which screen something sits beside, since a lesson has many. */
function besideItem(change: StoredChange, names: ReviewNames): ReviewItem[] {
  if (!["AnswerExplanation", "TutorFigure", "TutorSharedAnswer"].includes(change.model)) {
    return [];
  }

  const stepId = "row" in change && "stepId" in change.row ? change.row.stepId : null;

  const text =
    names.beside.get(change.id) ?? (typeof stepId === "string" ? names.beside.get(stepId) : null);

  return text ? [{ after: text, before: text, kind: "field", part: null }] : [];
}

export function toReviewItems(change: StoredChange, names: ReviewNames): ReviewItem[] {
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
    case "archive":
      return [{ change: "archived", kind: "presence" }];
    case "restore":
      return [{ change: "restored", kind: "presence" }];
    case "retire":
      return questionItems({ change: "removed", id: change.id, names });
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
    case "setChapters":
    case "setLessons":
      return change.fields.map((field) => ({
        after: idsOf(field.after).map((id) => names.titles.get(id) ?? ""),
        before: idsOf(field.before).map((id) => names.titles.get(id) ?? ""),
        kind: "list" as const,
        of: change.op === "setChapters" ? ("chapters" as const) : ("lessons" as const),
      }));
    case "attachPicture":
    case "detachPicture":
      return [pictureItem(change, names)];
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

    if (field.field === "mergedIntoId") {
      const nameOf = (id: unknown) =>
        typeof id === "string" ? (names.titles.get(id) ?? "") : null;

      return [{ into: nameOf(field.after), kind: "merge", was: nameOf(field.before) }];
    }

    if (field.field === "onPage") {
      const [before, after] = [toReaders(field.before), toReaders(field.after)];
      return [{ after, before, kind: "field", part: "audience" }];
    }

    // A bare name under a lesson's title would read as the lesson's own.
    if (change.model === "Skill" && field.field === "name") {
      return toFieldItem("topic", field.before, field.after);
    }

    return field.field === "productLines"
      ? productLineItems(field.before, field.after, names)
      : toFieldItem(field.field, field.before, field.after);
  });
}
