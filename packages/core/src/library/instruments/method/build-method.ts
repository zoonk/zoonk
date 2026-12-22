import {
  type ChordName,
  type MethodChapter,
  type MethodLesson,
  type MethodPart,
  type NoteName,
} from "../contract";
import { type LessonKey } from "./lesson-keys";

export type PartDraft = Omit<MethodPart, "key"> & { name: string };

/** A part an earlier lesson brought: `<lesson key>/<part>`. */
type EarlierPart = `${LessonKey}/${string}`;

export type LessonDraft = {
  adds?: { chords?: readonly ChordName[]; notes?: readonly NoteName[] };
  key: LessonKey;
  play: readonly (EarlierPart | PartDraft)[];
  /** Names of its new parts. */
  shows: readonly string[];
};

const CHAPTERS = [
  "firstSounds",
  "firstTune",
  "twoThings",
  "inTime",
  "more",
  "wholePiece",
] as const satisfies readonly MethodChapter[];

export type ChapterDrafts = Readonly<Record<MethodChapter, readonly LessonDraft[]>>;

function ownParts({ key, play }: LessonDraft): MethodPart[] {
  return play.flatMap((part) => {
    if (typeof part === "string") {
      return [];
    }

    const { name, ...written } = part;
    return [{ ...written, key: `${key}/${name}` }];
  });
}

export function buildMethod(chapters: ChapterDrafts): MethodLesson[] {
  const drafts = CHAPTERS.flatMap((chapter) =>
    chapters[chapter].map((draft) => ({ chapter, draft })),
  );

  const parts = new Map(
    drafts.flatMap(({ draft }) => ownParts(draft).map((part) => [part.key, part])),
  );

  function findPart(key: string): MethodPart {
    const part = parts.get(key);

    if (!part) {
      throw new Error(`No lesson brings the part ${key}`);
    }

    return part;
  }

  return drafts.map(({ chapter, draft: { adds, key, play, shows } }) => ({
    adds: { chords: adds?.chords ?? [], notes: adds?.notes ?? [] },
    chapter,
    key,
    play: play.map((part) => findPart(typeof part === "string" ? part : `${key}/${part.name}`)),
    shows: shows.map((name) => findPart(`${key}/${name}`)),
  }));
}
