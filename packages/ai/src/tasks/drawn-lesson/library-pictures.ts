import pictures from "./pictures.prompt.md";

/**
 * The icons a drawing and its lesson can name. A name is all their writers see of a picture, so one
 * that means two things is here as two exact names: `drawing compass` and `navigation compass`.
 * The rest are the library's on 27 Dec 2026. It's a fixed list, since it sits in the prompts' cached
 * part and the library grows with most lessons; a name in it that this database lacks is drawn as
 * any missing icon is.
 */
export const LIBRARY_PICTURES: ReadonlySet<string> = new Set(
  pictures.split(",").map((name) => name.trim()),
);
