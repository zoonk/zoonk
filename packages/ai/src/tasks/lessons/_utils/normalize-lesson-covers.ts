import { normalizeString } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { LIBRARY_PICTURES } from "../../drawn-lesson/library-pictures";

type RawCover = {
  /** Its place in the chapter, from 1. */
  lesson: number;
  line: string;
  /** Best first. */
  pictures: readonly string[];
};

export type RawLessonCovers = {
  covers: readonly RawCover[];
  /** `from` is the lesson a set starts at, counted from 1. */
  sets: readonly { from: number; title: string }[];
};

export type LessonCover = {
  line: string;
  /** Null when none of its pictures is one lessons draw from. */
  picture: string | null;
  /** Null when the name it got is already the chapter's, the lesson's or another set's. */
  setTitle: string | null;
};

export type CoverLesson = {
  /** What its cover already shows, which it keeps, so no other lesson of the chapter takes it. */
  cover?: { picture: string | null; setTitle: string | null };
  title: string;
};

const FINAL_PERIOD = /[.。]$/u;

function takePicture({
  drawn,
  names,
  taken,
}: {
  drawn: ReadonlySet<string>;
  names: readonly string[];
  taken: readonly (string | null)[];
}): string | null {
  const shown = names.map((name) => name.trim().toLowerCase()).filter((name) => drawn.has(name));
  return shown.find((name) => !taken.includes(name)) ?? null;
}

/** Every lesson's first choice is settled before any lesson falls back to its next one. */
function pickPictures({
  choices,
  drawn,
  lessons,
}: {
  choices: readonly (readonly string[])[];
  drawn: ReadonlySet<string>;
  lessons: readonly CoverLesson[];
}): (string | null)[] {
  const kept = lessons.map(({ cover }) => cover?.picture ?? null);
  const firstOnly = choices.map((names) => names.slice(0, 1));

  return [firstOnly, choices].reduce(
    (pictures, round) =>
      round.reduce(
        (taken, names, index) =>
          taken[index] || lessons[index]?.cover
            ? taken
            : taken.with(index, takePicture({ drawn, names, taken })),
        pictures,
      ),
    kept,
  );
}

function nameSets({
  chapterTitle,
  lessons,
  sets,
}: {
  chapterTitle: string;
  lessons: readonly CoverLesson[];
  sets: RawLessonCovers["sets"];
}): (string | null)[] {
  const titles = lessons.map(({ cover }, index) =>
    cover
      ? cover.setTitle
      : toPlainLine(sets.find((set) => set.from === index + 1)?.title ?? "").replace(
          FINAL_PERIOD,
          "",
        ),
  );

  const keys = titles.map((title) => normalizeString(title ?? ""));
  const kept = new Set(keys.filter((_, index) => lessons[index]?.cover));
  const chapterKey = normalizeString(chapterTitle);

  return titles.map((title, index) => {
    if (lessons[index]?.cover) {
      return title;
    }

    const key = keys[index] ?? "";

    const isTaken =
      key === chapterKey ||
      key === normalizeString(lessons[index]?.title ?? "") ||
      kept.has(key) ||
      keys.indexOf(key) !== index;

    return title && !isTaken ? title : null;
  });
}

/** The first one that's drawn and none of its lessons shows. */
export function pickCoursePicture({
  covers,
  drawn = LIBRARY_PICTURES,
  names,
}: {
  covers: readonly LessonCover[];
  drawn?: ReadonlySet<string>;
  names: readonly string[];
}): string | null {
  return takePicture({ drawn, names, taken: covers.map(({ picture }) => picture) });
}

/** Fails when a lesson without a cover got no line, which only another draft can write. */
export function normalizeLessonCovers({
  chapterTitle,
  drawn = LIBRARY_PICTURES,
  lessons,
  raw,
}: {
  chapterTitle: string;
  /** The pictures that can be shown. */
  drawn?: ReadonlySet<string>;
  lessons: readonly CoverLesson[];
  raw: RawLessonCovers;
}): LessonCover[] {
  const covers = lessons.map((lesson, index) => {
    const cover = raw.covers.find((entry) => entry.lesson === index + 1);
    const line = toPlainLine(cover?.line ?? "");

    if (!line && !lesson.cover) {
      throw new Error(`No cover line for lesson ${index + 1} of ${lessons.length}`);
    }

    return { line, pictures: cover?.pictures ?? [] };
  });

  const pictures = pickPictures({ choices: covers.map((cover) => cover.pictures), drawn, lessons });

  const setTitles = nameSets({ chapterTitle, lessons, sets: raw.sets });

  return covers.map(({ line }, index) => ({
    line,
    picture: pictures[index] ?? null,
    setTitle: setTitles[index] ?? null,
  }));
}
