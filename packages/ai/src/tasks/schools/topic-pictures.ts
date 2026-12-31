import pictures from "./topic-pictures.prompt.md";

/**
 * The library's pictures a topic can wear. It's the lessons' list without what a teacher of
 * six-year-olds wouldn't put on the wall (weapons, alcohol, organs, medicine), what only means something
 * on a screen or in a shop, and the stickers the schools app keeps for one thing each, such as
 * `calculator` for the subject of math.
 */
export const TOPIC_PICTURES: ReadonlySet<string> = new Set(
  pictures.split(",").map((name) => name.trim()),
);
