import { isDeepStrictEqual } from "node:util";
import { type ContentFixDetail } from "@/data/content-fixes/get-content-fix";
import { type StoredChange } from "@zoonk/core/content-fixes/contract";
import { listContentValueChanges } from "@zoonk/core/content-fixes/screen-content-rules";
import { type DrawingBook } from "@zoonk/core/library/drawings/drawing-contract";
import { drawingOfScreens } from "@zoonk/core/library/drawings/drawing-of-screens";
import { isSameScreen } from "@zoonk/core/library/drawings/same-screen";
import { isJsonObject } from "@zoonk/utils/json";

export type StoredScreens = Extract<StoredChange, { op: "setScreens" }>;
export type ReviewDrawings = ContentFixDetail["drawings"];

/** With the drawings its screens are on, for a lesson that has one. */
type ReviewedScreens = StoredScreens & {
  books: { after: DrawingBook | undefined; before: DrawingBook | undefined };
};

export type ScreenSnapshot = StoredScreens["before"];
export type SnapshotScreen = ScreenSnapshot["screens"][number];

/** Positions are the ones a reviewer reads: the first screen is 1. */
export type ScreenRow =
  | { position: number; screen: SnapshotScreen; status: "new" }
  | { screen: SnapshotScreen; status: "removed"; was: number }
  | { position: number; screen: SnapshotScreen; status: "unchanged" }
  | { position: number; screen: SnapshotScreen; status: "moved"; was: number }
  | {
      answerKey: boolean;
      baseChanged: boolean;
      before: SnapshotScreen;
      position: number;
      screen: SnapshotScreen;
      /** The example box or underline learners see on it changes. */
      quotes: boolean;
      status: "changed";
      /** Set when the screen also moved among the screens it kept. */
      was: number | null;
    };

export type ScreenQuotes = { example: string | null; underline: string | null };

export function quotesOf(screen: SnapshotScreen): ScreenQuotes {
  const { marks } = screen;

  return {
    example: isJsonObject(marks) && typeof marks.example === "string" ? marks.example : null,
    underline: isJsonObject(marks) && typeof marks.underline === "string" ? marks.underline : null,
  };
}

/** A screen whose words stay, and only its example box or underline changes. */
export function isMarkedOnly(row: ScreenRow): boolean {
  return row.status === "changed" && !row.baseChanged;
}

/** A screen the fix only marks again keeps its words, so its row says so instead of "Changed". */
export function changedLabel(row: Extract<ScreenRow, { status: "changed" }>): string {
  const label = isMarkedOnly(row) ? "Marked again" : "Changed";
  return row.was === null ? label : `${label}, was ${String(row.was)}`;
}

export function ideaIndexOf(screen: SnapshotScreen): number | null {
  const { marks } = screen;
  return isJsonObject(marks) && typeof marks.ideaIndex === "number" ? marks.ideaIndex : null;
}

/** Which of the old ideas each final idea is, by the `from` its entry named; a new idea is null. */
export function ideaSources(change: StoredScreens): (number | null)[] {
  const ideas = change.proposal?.ideas;
  const count = ideaCount(change.after.summary);

  return Array.from({ length: count }, (_, index) =>
    ideas ? (ideas[index]?.from ?? null) : index,
  );
}

function ideaCount(summary: unknown): number {
  return isJsonObject(summary) && Array.isArray(summary.ideas) ? summary.ideas.length : 0;
}

function ideaTexts(value: unknown): unknown[] {
  return isJsonObject(value) && Array.isArray(value.ideas)
    ? value.ideas.map((idea) => (isJsonObject(idea) ? idea.text : idea))
    : [];
}

/** A summary screen shows the map's ideas, so a map change reaches it without the screen changing. */
function showsMap(screen: SnapshotScreen, snapshot: ScreenSnapshot): boolean {
  return (
    screen.kind === "summary" &&
    isDeepStrictEqual(ideaTexts(screen.content), ideaTexts(snapshot.summary))
  );
}

/** A new drawing gives every screen on it another id to name, though most still show what they did. */
function looksTheSame({
  after,
  before,
  change: { books },
}: {
  after: SnapshotScreen;
  before: SnapshotScreen;
  change: ReviewedScreens;
}): boolean {
  const [was, is] = [books.before, books.after];

  return Boolean(
    was &&
    is &&
    isSameScreen({ book: was, content: before.content }, { book: is, content: after.content }),
  );
}

function sameScreen({
  after,
  before,
  change,
}: {
  after: SnapshotScreen;
  before: SnapshotScreen;
  change: ReviewedScreens;
}): boolean {
  return (
    before.kind === after.kind &&
    before.wordId === after.wordId &&
    before.sentenceId === after.sentenceId &&
    before.mediaAssetId === after.mediaAssetId &&
    (isDeepStrictEqual(before.content, after.content) ||
      looksTheSame({ after, before, change }) ||
      (showsMap(before, change.before) && showsMap(after, change.after)))
  );
}

/**
 * Which old screen each final screen keeps. A proposal names it by id, and an undo by the screens
 * it puts back; one stored before undos kept those is matched to the identical screens.
 */
function pairScreens(change: ReviewedScreens): (number | null)[] {
  const { after, before, from, proposal, restores } = change;

  if (from) {
    return from.map((id) =>
      id === null ? null : before.screens.findIndex((screen) => screen.id === id),
    );
  }

  if (proposal) {
    return proposal.screens.map((entry) =>
      "id" in entry && entry.id ? before.screens.findIndex(({ id }) => id === entry.id) : null,
    );
  }

  if (restores) {
    return restores.ids.map((id) => restores.places.findIndex((place) => place.id === id));
  }

  const used = new Set<number>();

  return after.screens.map((screen) => {
    const index = before.screens.findIndex(
      (candidate, at) => !used.has(at) && sameScreen({ after: screen, before: candidate, change }),
    );

    if (index === -1) {
      return null;
    }

    used.add(index);
    return index;
  });
}

/** The kept screens that stay in their old order; every other kept screen moved. */
function longestInOrder(indexes: readonly number[]): Set<number> {
  const tails: number[] = [];
  const previous = new Map<number, number | null>();

  for (const [at, value] of indexes.entries()) {
    let low = 0;
    let high = tails.length;

    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      const tail = tails[middle] ?? 0;

      if ((indexes[tail] ?? 0) < value) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }

    previous.set(at, low > 0 ? (tails[low - 1] ?? null) : null);
    tails[low] = at;
  }

  const kept = new Set<number>();
  let at = tails.at(-1) ?? null;

  while (at !== null) {
    kept.add(indexes[at] ?? -1);
    at = previous.get(at) ?? null;
  }

  return kept;
}

function baseScreenChanged({
  after,
  before,
  change,
  sources,
}: {
  after: SnapshotScreen;
  before: SnapshotScreen;
  change: ReviewedScreens;
  sources: readonly (number | null)[];
}): boolean {
  const afterIdea = ideaIndexOf(after);

  return (
    !sameScreen({ after, before, change }) ||
    before.sourceId !== after.sourceId ||
    before.sourcePage !== after.sourcePage ||
    (afterIdea === null ? null : (sources[afterIdea] ?? null)) !== ideaIndexOf(before) ||
    Boolean(after.wordId && change.changedWordIds.includes(after.wordId)) ||
    Boolean(after.sentenceId && change.changedSentenceIds.includes(after.sentenceId))
  );
}

function keptRow({
  anchored,
  before,
  change,
  marked,
  position,
  redrawn,
  screen,
  sources,
  was,
}: {
  anchored: boolean;
  before: SnapshotScreen;
  /** Whether the fix marks the screen's example box and underline again. */
  marked: boolean;
  /** Whether the fix draws the screen's picture anew, even from the request it has. */
  redrawn: boolean;
  change: ReviewedScreens;
  position: number;
  screen: SnapshotScreen;
  sources: readonly (number | null)[];
  was: number;
}): ScreenRow {
  const baseChanged = redrawn || baseScreenChanged({ after: screen, before, change, sources });
  const quotes = marked || !isDeepStrictEqual(quotesOf(before), quotesOf(screen));

  if (baseChanged || quotes) {
    return {
      answerKey: listContentValueChanges({ after: screen.content, before: before.content }).some(
        (value) => value.isAnswerKey,
      ),
      baseChanged,
      before,
      position,
      quotes,
      screen,
      status: "changed",
      was: anchored ? null : was,
    };
  }

  return anchored
    ? { position, screen, status: "unchanged" }
    : { position, screen, status: "moved", was };
}

/**
 * The lesson's screens in their final order, each with what the fix does to it. A removed screen
 * sits where it was among the screens that kept their order.
 */
export function readScreenRows(stored: StoredScreens, drawings: ReviewDrawings): ScreenRow[] {
  const bookOf = ({ screens }: ScreenSnapshot) => drawings.get(drawingOfScreens(screens) ?? "");
  const books = { after: bookOf(stored.after), before: bookOf(stored.before) };
  const change: ReviewedScreens = { ...stored, books };

  const pairs = pairScreens(change);
  const sources = ideaSources(change);
  const keptIndexes = pairs.filter((index): index is number => index !== null && index >= 0);
  const anchored = longestInOrder(keptIndexes);

  const removed = change.before.screens
    .map((screen, index) => ({ index, screen }))
    .filter(({ index }) => !keptIndexes.includes(index));

  const markedPositions = new Set(
    (change.mediaLinks ?? []).flatMap((link) => (link.target === "marks" ? link.positions : [])),
  );

  const redrawnPositions = new Set(
    (change.mediaLinks ?? []).flatMap((link) => (link.target === "picture" ? [link.position] : [])),
  );

  const rows: ScreenRow[] = [];
  let placed = 0;

  const placeRemoved = (upTo: number) => {
    for (const { index, screen } of removed.slice(placed)) {
      if (index >= upTo) {
        return;
      }

      rows.push({ screen, status: "removed", was: index + 1 });
      placed += 1;
    }
  };

  for (const [at, screen] of change.after.screens.entries()) {
    const index = pairs[at] ?? null;
    const before = index === null ? undefined : change.before.screens[index];

    if (index === null || !before) {
      rows.push({ position: at + 1, screen, status: "new" });
    } else {
      if (anchored.has(index)) {
        placeRemoved(index);
      }

      rows.push(
        keptRow({
          anchored: anchored.has(index),
          before,
          change,
          marked: markedPositions.has(screen.position),
          position: at + 1,
          redrawn: redrawnPositions.has(screen.position),
          screen,
          sources,
          was: index + 1,
        }),
      );
    }
  }

  placeRemoved(Number.POSITIVE_INFINITY);
  return rows;
}
