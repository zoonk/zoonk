import { toleranceSchema } from "../../../library/activities/activity-schemas";
import { mapRegions } from "../../../library/activities/map-regions";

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
  groupId: [["groups"]],
  output: [
    ["fields", "outputs"],
    ["fields", "spans"],
  ],
  y: [["outputs"]],
};

const LABELS = ["label", "text", "title", "name", "prompt"];

/** What a learner reads for something the screen names by its id. */
function wordsOf(named: unknown): string | null {
  const label = LABELS.map((key) => entry(named, key)).find((words) => words);
  return typeof label === "string" ? label : null;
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
  return named === undefined ? null : wordsOf(named);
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
  right: { list: "pairs", with: "left" },
};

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
      typeof entry(row, "answer") === "number" &&
      entry(row, "tolerance") !== undefined) ||
    (key === "orderMatters" && Array.isArray(entry(row, "rows")))
  );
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

/** What a learner puts together: a card and its group, or two halves of a pair. */
function sayTogether(place: Place): string | null {
  const { parents, value } = place;
  const { key: part, list, row } = locate(place);
  const name = (key: string) => nameOf({ id: entry(row, key), key, parents });

  switch (`${list ?? ""}.${part}`) {
    case "items.text":
      return toArrow(value, name("groupId"));
    case "pairs.left":
      return toArrow(value, entry(row, "right"));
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
    (key === "ids" ? regionName(place) : null) ??
    nameOf({ id: value, key, parents }) ??
    withPlace(place, words)
  );
}

const RIGHT_LISTS: ReadonlySet<string> = new Set(["acceptedAnswers", "answers"]);
const MARKS = ["isCorrect", "isTrue"];
const MARKED: ReadonlySet<string> = new Set(["statement", "text"]);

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

  if (
    path.some((part) => RIGHT_LISTS.has(part)) ||
    (keyOf(path) === "ids" && path.includes("target"))
  ) {
    return true;
  }

  if (key === "answer") {
    return entry(row, "tolerance") !== undefined || entry(row, "blank") === true || null;
  }

  if (!MARKED.has(key)) {
    return null;
  }

  const mark = MARKS.map((name) => entry(row, name)).find((is) => typeof is === "boolean");

  if (typeof mark === "boolean") {
    return mark;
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
