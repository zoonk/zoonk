/**
 * Where an activity names one of its own parts by id, `*` standing for any place. Anything else that
 * says the same as an id, such as a shape's `y`, is a formula, a coordinate or someone's words.
 */
const REFERENCES = [
  "check.output",
  "fields.drawn.asks.*.itemId",
  "fields.drawn.endings.*.groupId",
  "fields.errorStepId",
  "fields.items.*.groupId",
  "fields.plot.y",
];

/** A region of our maps to find, whose id is the map's own. */
const MAP_TARGET = "target";

function matches(path: readonly string[], patterns: readonly string[]): boolean {
  const [first, ...rest] = path;
  const own = first === "explore" ? rest : path;

  return patterns.some((pattern) => {
    const keys = pattern.split(".");

    return (
      keys.length === own.length && keys.every((key, index) => key === "*" || key === own[index])
    );
  });
}

/** Whether the text at `path` of a screen's content is the id of one of its parts. */
export function isPartId(path: readonly string[]): boolean {
  return path.at(-1) === "id" && !path.includes(MAP_TARGET);
}

/** Whether the text at `path` of a screen's content names another of its parts by id. */
export function isPartReference(path: readonly string[]): boolean {
  return matches(path, REFERENCES);
}
