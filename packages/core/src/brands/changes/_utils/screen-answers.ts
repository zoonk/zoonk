import { toleranceSchema } from "../../../library/activities/activity-schemas";
import { mapRegions } from "../../../library/activities/map-regions";
import { sceneSolution, sceneTemplate } from "../../../library/activities/templates/scene";
import { SCALE } from "../../../library/activities/templates/table-layout";

/** One value of a screen: the keys that lead to it, and what's at each of them from the screen down. */
export type Place = { parents: readonly unknown[]; path: readonly string[]; value: unknown };

export function entry(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null && Object.hasOwn(value, key)
    ? Reflect.get(value, key)
    : undefined;
}

function at(value: unknown, path: readonly string[]): unknown {
  return path.reduce((current, key) => entry(current, key), value);
}

function listAt(value: unknown, path: readonly string[]): unknown[] {
  const list = at(value, path);
  return Array.isArray(list) ? list : [];
}

function plain(value: unknown): string | null {
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

/** Where a value that names something else by its id finds it, in what holds both. */
const NAMED_IN: Partial<Record<string, readonly string[][]>> = {
  add: [["source", "facts"]],
  chip: [["chips"]],
  fact: [["source", "facts"]],
  from: [["nodes"]],
  groupId: [["groups"]],
  line: [["lines"]],
  output: [
    ["fields", "outputs"],
    ["fields", "spans"],
    ["fields", "steps"],
    ["fields", "before", "facts"],
  ],
  row: [["rows"]],
  subtract: [["source", "facts"]],
  to: [["nodes"]],
  y: [["outputs"]],
};

const LABELS = ["label", "text", "title", "name", "prompt"];

/** What a fact holds, which is all its button says. */
function valueOf(fact: unknown): string | null {
  const value = entry(fact, "value");
  return amountOf(value) ?? plain(entry(value, "text")) ?? plain(entry(value, "day"));
}

/** What a learner reads for something the screen names by its id. */
function wordsOf(named: unknown, parents: readonly unknown[]): string | null {
  const label = LABELS.map((key) => entry(named, key)).find((words) => words);
  const fact = entry(named, "fact");

  return (
    [label, valueOf(named)].filter((words) => typeof words === "string").join(": ") ||
    (typeof fact === "string" ? nameOf({ id: fact, key: "fact", parents }) : null)
  );
}

function amountOf(value: unknown): string | null {
  const minor = entry(value, "minor");

  return typeof minor === "number"
    ? `${String(minor / SCALE)} ${plain(entry(value, "unit")) ?? ""}`.trim()
    : null;
}

type Name = { id: unknown; key: string; parents: readonly unknown[] };

function findNamed({ id, key, parents }: Name): unknown {
  return parents
    .toReversed()
    .flatMap((parent) => (NAMED_IN[key] ?? []).flatMap((path) => listAt(parent, path)))
    .find((row) => entry(row, "id") === id);
}

function nameOf(name: Name): string | null {
  const named = findNamed(name);
  return named === undefined ? null : wordsOf(named, name.parents);
}

function toArrow(from: unknown, to: unknown): string | null {
  const [left, right] = [plain(from), plain(to)];
  return left !== null && right !== null ? `${left} → ${right}` : null;
}

export function keyOf(path: readonly string[]): string {
  return path.findLast((part) => !/^\d+$/u.test(part)) ?? "";
}

/**
 * Where a value sits: `key` in `row`, which is one of `list` in `owner`. For a list of plain texts,
 * `key` is its place and `parent` names the list.
 */
function locate({ parents, path }: Pick<Place, "parents" | "path">) {
  const [key = "", parent, list] = path.toReversed();
  const [row, above, owner] = parents.toReversed();
  return { above, key, list, owner, parent, row };
}

const TOLD_BY_ROW: Partial<Record<string, { list: string; with: string }>> = {
  groupId: { list: "items", with: "text" },
  part: { list: "parts", with: "label" },
  right: { list: "pairs", with: "left" },
  to: { list: "links", with: "from" },
};

/** A table's cell, its column's heading or one of its facts, each told in one line. */
export function isTablePart(path: readonly string[]): boolean {
  const [key, parent, above] = path.toReversed();

  return (
    parent === "cells" ||
    (key === "header" && above === "columns") ||
    (parent === "facts" && above === "source")
  );
}

type Named = Pick<Place, "parents" | "value">;

/** What a cell shows, or what a learner puts there. */
function sayCell({ parents, value }: Named): string | null {
  const given = entry(value, "given");
  const sum = entry(value, "sum");

  if (given !== undefined) {
    return plain(given) ?? wordsOf({ value: given }, parents);
  }

  if (sum === undefined) {
    const chip = findNamed({ id: entry(value, "chip"), key: "chip", parents });
    const fact = findNamed({ id: entry(chip, "fact"), key: "fact", parents });
    return valueOf(fact) ?? wordsOf(chip, parents);
  }

  const namesOf = (key: "add" | "subtract") =>
    listAt(sum, [key]).map((id) => nameOf({ id, key, parents }) ?? "–");

  return [namesOf("add").join(" + "), ...namesOf("subtract")].join(" − ");
}

/** The columns of the table a cell is in, in the order they're on screen. */
export function listColumns(parents: readonly unknown[]): unknown[] {
  return (
    parents.map((parent) => listAt(parent, ["columns"])).findLast(({ length }) => length > 0) ?? []
  );
}

function sayTablePart({ parents, path, value }: Place): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  const [key, list] = path.toReversed();

  if (list === "facts") {
    return wordsOf(value, parents);
  }

  const words = sayCell({ parents, value });

  if (key === "header") {
    return words;
  }

  const column = listColumns(parents).find((row) => entry(row, "id") === key);
  return toArrow(sayCell({ parents, value: entry(column, "header") }) ?? "–", words ?? "–");
}

/** Whether another line says it: a card's group beside the card, the tolerance beside the answer. */
export function isToldElsewhere(place: Place): boolean {
  const { above, key, list, parent, row } = locate(place);
  const told = TOLD_BY_ROW[key];

  if (told && list === told.list) {
    return typeof entry(row, told.with) === "string";
  }

  if (key === "errorStepId") {
    return listAt(row, ["steps"]).some((step) => entry(step, "id") === entry(row, key));
  }

  if (parent === "tolerance") {
    return typeof entry(above, "answer") === "number";
  }

  return (
    (key === "unit" &&
      (typeof entry(row, "minor") === "number" ||
        (typeof entry(row, "answer") === "number" && entry(row, "tolerance") !== undefined))) ||
    (key === "orderMatters" && Array.isArray(entry(row, "rows")))
  );
}

/** What each turn of a scene shows, and what a learner marks in it. */
function sayScene(round: number, fields: unknown): string | null {
  const parsed = sceneTemplate.fields.safeParse(fields);

  const isPlayable = parsed.data?.rounds.every(({ variants }) =>
    variants[0]?.rows.some(({ fair }) => fair),
  );

  if (!parsed.success || !isPlayable) {
    return null;
  }

  const { switches, things } = parsed.data;
  const frame = sceneSolution(parsed.data).frames[round];
  const seen = switches.map(({ options }, index) => options[Number(frame?.positions[index])]);
  const marked = (frame?.marked ?? []).map((index) => things[index]?.name);

  return toArrow(seen.join(", "), marked.join(", ") || "–");
}

const PERCENT = new Intl.NumberFormat("en", { maximumFractionDigits: 4, style: "percent" });

/** A number people work out, with how far off still counts. */
function sayAnswer(row: unknown): string {
  const tolerance = toleranceSchema.safeParse(entry(row, "tolerance")).data;

  const off =
    tolerance?.kind === "relative"
      ? PERCENT.format(tolerance.value)
      : String(tolerance?.value ?? 0);

  const margin = tolerance && tolerance.value > 0 ? ` ± ${off}` : "";

  return (
    [plain(entry(row, "answer")), plain(entry(row, "unit"))].filter(Boolean).join(" ") + margin
  );
}

/** A list whose order counts says each row's place in it. */
function withPlace(place: Place, words: string): string {
  const { above, key, list, parent } = locate(place);
  const isStep = parent === "steps" || (list === "steps" && key === "text");
  const isOrdered = isStep || (parent === "rows" && entry(above, "orderMatters") === true);
  const index = place.path.findLast((part) => /^\d+$/u.test(part));
  return isOrdered ? `${String(Number(index) + 1)}. ${words}` : words;
}

/** What a learner puts together: a card and its group, two halves of a pair, a cause and its effect. */
function sayTogether(place: Place): string | null {
  const { parents, value } = place;
  const { key: part, list, owner, parent, row } = locate(place);
  const name = (key: string) => nameOf({ id: entry(row, key), key, parents });

  switch (`${list ?? ""}.${part}`) {
    case "items.text":
      return toArrow(value, name("groupId"));
    case "links.from":
      return toArrow(name("from"), name("to"));
    case "pairs.left":
      return toArrow(value, entry(row, "right"));
    case "parts.label":
      return toArrow(entry(row, "part"), value);
    case "rounds.start":
      return sayScene(Number(parent), owner);
    default:
      return null;
  }
}

function regionName({ parents, value }: Place): string | undefined {
  const map = parents.map((parent) => plain(entry(parent, "baseMapId"))).find(Boolean);
  return mapRegions(map ?? "").find(({ id }) => id === value)?.name;
}

/** A value as a learner reads it, with what decides whether they're right about it. */
export function sayValue(place: Place): string | null {
  const { parents, path, value } = place;
  const { key: field, row } = locate(place);

  if (isTablePart(path)) {
    return sayTablePart(place);
  }

  if (isToldElsewhere(place)) {
    return null;
  }

  if (Array.isArray(value)) {
    const cells = value.map((cell) => plain(cell) ?? "–").join(" · ");
    return cells ? withPlace(place, cells) : null;
  }

  const words = plain(value);

  if (words === null) {
    return null;
  }

  if (field === "answer" && entry(row, "tolerance") !== undefined) {
    return sayAnswer(row);
  }

  const key = keyOf(path);

  return (
    sayTogether(place) ??
    (key === "minor" ? amountOf(row) : null) ??
    (key === "ids" ? regionName(place) : null) ??
    nameOf({ id: value, key, parents }) ??
    withPlace(place, words)
  );
}

const RIGHT_LISTS: ReadonlySet<string> = new Set(["acceptedAnswers", "answers"]);
const MARKS = ["isCorrect", "isStrong", "isTarget", "isTrue"];
const MARKED: ReadonlySet<string> = new Set(["quote", "statement", "text"]);

/** The mark of a right answer, which its own words show. */
export function isToldByMark(place: Place): boolean {
  const { key, row } = locate(place);

  return key === "blank"
    ? typeof entry(row, "answer") === "string"
    : MARKS.includes(key) && [...MARKED].some((words) => typeof entry(row, words) === "string");
}

/** Whether someone who picks or gives this value is right; null for one nobody picks. */
export function isRight(place: Place): boolean | null {
  const { parents, path, value } = place;
  const { key, list, owner, row } = locate(place);

  if (value === undefined || value === null) {
    return null;
  }

  if (isTablePart(path)) {
    return entry(value, "cell") === undefined ? null : true;
  }

  if (
    path.some((part) => RIGHT_LISTS.has(part)) ||
    (keyOf(path) === "ids" && path.includes("target"))
  ) {
    return true;
  }

  if (key === "answer") {
    return entry(row, "tolerance") !== undefined || entry(row, "blank") === true || null;
  }

  if (key === "start" && list === "rounds") {
    return true;
  }

  if (!MARKED.has(key)) {
    return null;
  }

  const mark = MARKS.map((name) => entry(row, name)).find((is) => typeof is === "boolean");

  if (typeof mark === "boolean") {
    return mark;
  }

  if (list === "passages") {
    return entry(row, "target") !== undefined;
  }

  const error = entry(owner, "errorStepId");

  if (list === "steps" && typeof error === "string") {
    return entry(row, "id") === error;
  }

  return list === "options" ? isTraced({ parents, pause: owner, value }) : null;
}

/** A pause of a program asks what a variable holds then, so the trace says which answer is right. */
function isTraced({
  parents,
  pause,
  value,
}: Pick<Place, "parents" | "value"> & { pause: unknown }): boolean | null {
  const step = parents
    .map((parent) => at(parent, ["trace", String(entry(pause, "step"))]))
    .find(Boolean);

  const traced = listAt(step, ["values"]).find(
    (row) => entry(row, "name") === entry(pause, "variable"),
  );

  return traced === undefined ? null : String(entry(traced, "value")) === String(value).trim();
}

/** One of the steps a learner finds the mistake in. */
export function isSearched(place: Place): boolean {
  const { key, list, owner } = locate(place);
  return list === "steps" && key === "text" && typeof entry(owner, "errorStepId") === "string";
}
