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

type CoverLesson = { title: string };

const FINAL_PERIOD = /[.。]$/u;

function takePicture({
  names,
  taken,
}: {
  names: readonly string[];
  taken: readonly (string | null)[];
}): string | null {
  const known = names
    .map((name) => name.trim().toLowerCase())
    .filter((name) => LIBRARY_PICTURES.has(name));

  return known.find((name) => !taken.includes(name)) ?? null;
}

/** Every lesson's first choice is settled before any lesson falls back to its next one. */
function pickPictures(choices: readonly (readonly string[])[]): (string | null)[] {
  const first = choices.map((names) => takePicture({ names: names.slice(0, 1), taken: [] }));
  const kept = first.map((name, index) => (first.indexOf(name) === index ? name : null));

  return choices.reduce(
    (taken, names, index) =>
      taken[index] ? taken : taken.with(index, takePicture({ names, taken })),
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
  const titles = lessons.map((_, index) =>
    toPlainLine(sets.find((set) => set.from === index + 1)?.title ?? "").replace(FINAL_PERIOD, ""),
  );

  const keys = titles.map((title) => normalizeString(title));
  const chapterKey = normalizeString(chapterTitle);

  return titles.map((title, index) => {
    const key = keys[index] ?? "";

    const isTaken =
      key === chapterKey ||
      key === normalizeString(lessons[index]?.title ?? "") ||
      keys.indexOf(key) !== index;

    return title && !isTaken ? title : null;
  });
}

/** Fails when a lesson got no line, which only another draft can write. */
export function normalizeLessonCovers({
  chapterTitle,
  lessons,
  raw,
}: {
  chapterTitle: string;
  lessons: readonly CoverLesson[];
  raw: RawLessonCovers;
}): LessonCover[] {
  const covers = lessons.map((_, index) => {
    const cover = raw.covers.find((entry) => entry.lesson === index + 1);
    const line = toPlainLine(cover?.line ?? "");

    if (!line) {
      throw new Error(`No cover line for lesson ${index + 1} of ${lessons.length}`);
    }

    return { line, pictures: cover?.pictures ?? [] };
  });

  const pictures = pickPictures(covers.map((cover) => cover.pictures));
  const setTitles = nameSets({ chapterTitle, lessons, sets: raw.sets });

  return covers.map(({ line }, index) => ({
    line,
    picture: pictures[index] ?? null,
    setTitle: setTitles[index] ?? null,
  }));
}
