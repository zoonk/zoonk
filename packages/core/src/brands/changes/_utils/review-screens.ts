import { isDeepStrictEqual } from "node:util";
import { isJsonObject } from "@zoonk/utils/json";
import { type StoredChange } from "../../../content-fixes/contract";
import { type ReviewItem } from "./review-item";
import { type ReviewNames } from "./review-names";
import { changesLine, readScreen } from "./screen-lines";

export function screenItem({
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

function withoutImage(content: unknown): unknown {
  return isJsonObject(content)
    ? Object.fromEntries(Object.entries(content).filter(([key]) => key !== "image"))
    : content;
}

export function lessonScreenItems(change: ScreensChange, names: ReviewNames): ReviewItem[] {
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

  // A picture being drawn is listed with the change's new media, description included.
  const drawn = new Set(
    change.mediaLinks?.flatMap((link) => (link.target === "picture" ? [link.position] : [])),
  );

  const shown = change.after.screens.flatMap((screen, index) => {
    const read = drawn.has(index) ? withoutImage : (content: unknown) => content;
    const from = previous[index] ?? null;

    const item = screenItem({
      after: read(screen.content),
      before: read(from?.content ?? null),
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

/** A practice question has no title, so it's told by what it asks. */
export function questionItems({
  change,
  id,
  names,
}: {
  change: "removed" | "restored";
  id: string;
  names: ReviewNames;
}): ReviewItem[] {
  const content = names.questions.get(id) ?? null;
  const pictures = { after: null, before: null };

  return [
    { change, kind: "presence" },
    screenItem({ after: content, before: content, names, pictures, position: 1 }),
  ];
}
