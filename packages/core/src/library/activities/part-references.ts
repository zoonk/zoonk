/**
 * Where an activity names one of its own parts by id, `*` standing for any place. Anything else that
 * says the same as an id, such as a shape's `y`, is a formula, a coordinate or someone's words.
 */
const REFERENCES = [
  "check.output",
  "fields.chips.*.fact",
  "fields.columns.*.header.chip",
  "fields.derived.*.row",
  "fields.drawn.asks.*.itemId",
  "fields.drawn.endings.*.groupId",
  "fields.errorStepId",
  "fields.items.*.groupId",
  "fields.links.*.from",
  "fields.links.*.to",
  "fields.plot.y",
  "fields.rows.*.cells.*.chip",
  "fields.rows.*.cells.*.sum.add.*",
  "fields.rows.*.cells.*.sum.subtract.*",
  "fields.shift.line",
];

/** A table names its cells apart from its rows and columns. */
const CELLS = ["fields.columns.*.header.cell", "fields.rows.*.cells.*.cell"];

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
  return (path.at(-1) === "id" && !path.includes(MAP_TARGET)) || matches(path, CELLS);
}

/** Whether the text at `path` of a screen's content names another of its parts by id. */
export function isPartReference(path: readonly string[]): boolean {
  return matches(path, REFERENCES);
}

/** Whether what's at `path` is kept by the ids of a table's columns. */
export function isKeyedByPart(path: readonly string[]): boolean {
  return matches(path, ["fields.rows.*.cells"]);
}
