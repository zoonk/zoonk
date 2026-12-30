import { isDeepStrictEqual } from "node:util";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type StoredChange } from "../../../content-fixes/contract";
import { readSavedLessonMap } from "../../../library/lessons/lesson-map";
import { type SavedStepMarks, readSavedStepMarks } from "../../../library/marks/step-marks";
import { readProduct, toScreenPicture, withoutShown } from "./product-screen";
import { type LessonItem, type ReviewItem } from "./review-item";
import { type ReviewNames } from "./review-names";
import { changesLine, readScreen, readScreenTexts } from "./screen-lines";

type ScreenItem = Extract<ReviewItem, { kind: "screen" }>;

export function screenItem({
  after,
  before,
  isDrawn = true,
  names,
  pictures,
  position,
  was = null,
}: {
  after: unknown;
  before: unknown;
  /** Until it's drawn, a picture is listed with the change's new media, description included. */
  isDrawn?: boolean;
  names: ReviewNames;
  pictures: { after: string | null; before: string | null };
  position: number;
  was?: number | null;
}): ScreenItem {
  const pictureOf = (id: string | null, content: unknown) =>
    toScreenPicture((id && names.pictures.get(id)) || null, content);

  const kept = before === null ? "added" : "changed";
  const words = { after: withoutShown(after), before: withoutShown(before) };
  const { drawing, hasUnseen, lines } = readScreen(words);
  const { facts, ...product } = readProduct({ after, before });

  const shown = isDrawn
    ? lines
    : readScreen({ after: withoutImage(words.after), before: withoutImage(words.before) }).lines;

  return {
    ...product,
    change: after === null ? "removed" : kept,
    facts: [...(drawing ? [{ ...drawing, part: "drawing" as const }] : []), ...facts],
    hasUnseen,
    kind: "screen",
    lines: shown,
    optionPictures: [],
    picture: {
      after: pictureOf(pictures.after, after),
      before: pictureOf(pictures.before, before),
    },
    position,
    was,
  };
}

type ScreensChange = Extract<StoredChange, { op: "setScreens" }>;
type SnapshotScreen = ScreensChange["after"]["screens"][number];

type Told =
  /** Its words, picture, highlight or source. */
  | "shown"
  /** Ours, and nothing a proposal says. */
  | "ours"
  /** Told only as something that changes. */
  | "unseen";

/** How each part of a stored screen reaches the approver. A new one doesn't compile until it's here. */
const SCREEN_PARTS = {
  content: "shown",
  contractVersion: "ours",
  id: "ours",
  itemId: "ours",
  kind: "unseen",
  marks: "shown",
  mediaAssetId: "shown",
  optionPictures: "shown",
  originId: "ours",
  pictureAvailableAt: "ours",
  pictureRedraws: "ours",
  pictureRemovedAt: "ours",
  position: "shown",
  provenance: "ours",
  sentenceId: "unseen",
  skillId: "unseen",
  sourceId: "shown",
  sourcePage: "shown",
  sources: "ours",
  wordId: "unseen",
} satisfies Record<keyof SnapshotScreen, Told>;

const MARK_PARTS = {
  example: "shown",
  iconId: "unseen",
  iconNeed: "unseen",
  iconPending: "ours",
  ideaIndex: "ours",
  underline: "shown",
} satisfies Record<keyof SavedStepMarks, Told>;

function pickUnseen<Row extends object>(row: Row | null, parts: Record<string, Told>) {
  return Object.fromEntries(
    Object.entries(row ?? {}).filter(([part, value]) => parts[part] === "unseen" && value !== null),
  );
}

/** What a screen has that no line, picture or fact tells, the idea it's about by its words. */
function extrasOf(screen: SnapshotScreen, { summary }: ScreensChange["after"]) {
  const marks = readSavedStepMarks(screen.marks);
  const idea = readSavedLessonMap(summary)?.ideas[marks?.ideaIndex ?? -1]?.text ?? null;
  return { ...pickUnseen(screen, SCREEN_PARTS), ...pickUnseen(marks, MARK_PARTS), idea };
}

/** A new screen's kind, skill and idea are how any new one is put together. */
function newExtrasOf({ marks }: SnapshotScreen) {
  return { iconId: readSavedStepMarks(marks)?.iconId ?? null };
}

const NO_EXTRAS = { iconId: null };

const optionsSchema = z.object({
  options: z.array(
    z.object({
      id: z.string(),
      picture: z.object({ alt: z.string() }).optional(),
      text: z.string(),
    }),
  ),
});

/** The pictures someone tells apart, each with its option's words. */
function listOptionPictures(
  { content, optionPictures }: SnapshotScreen,
  { pictures }: ReviewNames,
): ScreenItem["optionPictures"] {
  const { options = [] } = optionsSchema.safeParse(content).data ?? {};

  return optionPictures.flatMap(({ mediaAssetId, optionId }) => {
    const picture = pictures.get(mediaAssetId);
    const option = options.find(({ id }) => id === optionId);
    const alt = option?.picture?.alt ?? picture?.alt ?? null;
    return picture ? [{ option: option?.text ?? "", picture: { ...picture, alt } }] : [];
  });
}

/** Its framed example, then what's underlined, a line each. */
function readHighlight({ marks }: SnapshotScreen): string | null {
  const saved = readSavedStepMarks(marks);
  return [saved?.example, saved?.underline].filter(Boolean).join("\n") || null;
}

function readSource({ sourceId, sourcePage }: SnapshotScreen, names: ReviewNames): string | null {
  const title = sourceId && (names.titles.get(sourceId) ?? sourceId);
  return title && sourcePage ? `${title}, ${String(sourcePage)}` : title;
}

function listFacts(
  { after, before }: { after: SnapshotScreen; before: SnapshotScreen | null },
  names: ReviewNames,
): ScreenItem["facts"] {
  const highlight = {
    after: readHighlight(after),
    before: before && readHighlight(before),
    part: "highlight" as const,
  };

  const source = {
    after: readSource(after, names),
    before: before && readSource(before, names),
    part: "source" as const,
  };

  return [highlight, source].filter((fact) => fact.after !== fact.before);
}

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

/** Its closing screen already says a new lesson's ideas, so what's left to tell is their short names. */
function saidOnScreen({ after, before }: ScreensChange): ReadonlySet<string> {
  const closing = before.screens.length === 0 ? after.screens : [];

  return new Set(
    closing.flatMap(({ content, kind }) => (kind === "summary" ? readScreenTexts(content) : [])),
  );
}

function showsTheSame(from: SnapshotScreen, screen: SnapshotScreen): boolean {
  return (
    from.mediaAssetId === screen.mediaAssetId &&
    isDeepStrictEqual(from.optionPictures, screen.optionPictures) &&
    isDeepStrictEqual(from.content, screen.content)
  );
}

/** What a lesson keeps beside its screens, told whenever any of it changes. */
function lessonPartItems(change: ScreensChange): LessonItem[] {
  const { after, before } = change;
  const said = saidOnScreen(change);

  const parts = [
    { after: after.summary, before: before.summary, of: "ideas" as const },
    { after: byId(after.words), before: byId(before.words), of: "words" as const },
    { after: byId(after.sentences), before: byId(before.sentences), of: "words" as const },
  ];

  const taken = (change.taken ?? []).map(({ text }) => ({ after: null, before: text }));

  const answers = [...(change.said ?? []), ...taken].map(({ after: now, before: was }) => ({
    after: now,
    before: was,
    correct: null,
    role: "text" as const,
  }));

  const told: LessonItem[] =
    answers.length > 0 ? [{ hasUnseen: false, kind: "lesson", lines: answers, of: "answers" }] : [];

  const items = parts.flatMap(({ of, ...part }): LessonItem[] => {
    if (isDeepStrictEqual(part.after, part.before)) {
      return [];
    }

    const { drawing, hasUnseen, lines } = readScreen(part);
    const isHidden = drawing !== null || hasUnseen;
    const changed = lines.filter((line) => changesLine(line));
    const untold = changed.filter(({ after: text }) => text === null || !said.has(text));

    return untold.length > 0 || changed.length === 0 || isHidden
      ? [{ hasUnseen: isHidden || changed.length === 0, kind: "lesson", lines: untold, of }]
      : [];
  });

  return [...items, ...told];
}

function withoutImage(content: unknown): unknown {
  return isJsonObject(content)
    ? Object.fromEntries(Object.entries(content).filter(([key]) => key !== "image"))
    : content;
}

export function lessonScreenItems(change: ScreensChange, names: ReviewNames): LessonItem[] {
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

  const drawn = new Map(
    change.mediaLinks?.flatMap((link) =>
      link.target === "picture" ? [[link.position, names.drawn?.get(link.key) ?? null]] : [],
    ),
  );

  const shown = change.after.screens.flatMap((screen, index) => {
    const from = previous[index] ?? null;

    const item = screenItem({
      after: screen.content,
      before: from?.content ?? null,
      isDrawn: !drawn.has(index),
      names,
      pictures: { after: screen.mediaAssetId, before: from?.mediaAssetId ?? null },
      position: index + 1,
      was: from ? (moved.get(from.id) ?? null) : null,
    });

    const changesExtras = !isDeepStrictEqual(
      from ? extrasOf(from, change.before) : NO_EXTRAS,
      from ? extrasOf(screen, change.after) : newExtrasOf(screen),
    );

    const facts = [...item.facts, ...listFacts({ after: screen, before: from }, names)];

    const stays =
      from !== null &&
      item.was === null &&
      !changesExtras &&
      facts.length === 0 &&
      showsTheSame(from, screen);

    return stays
      ? []
      : [
          {
            ...item,
            facts,
            hasUnseen: item.hasUnseen || changesExtras,
            optionPictures: listOptionPictures(screen, names),
            picture: {
              ...item.picture,
              after:
                toScreenPicture(drawn.get(index) ?? null, screen.content) ?? item.picture.after,
            },
          },
        ];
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
