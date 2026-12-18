import { type ExamStructure } from "./blueprint-contract";
import { normalizeText } from "./passage-check";
import { countFacts, fillGaps, saysMore } from "./reading-merge";

type MockTask = NonNullable<
  NonNullable<ExamStructure["mock"]>["sections"][number]["tasks"]
>[number];

function toIdentifiers(tasks: MockTask[]): string[] | null {
  const ids = tasks.map((task) => task.officialIdentifier);
  return ids.every((id) => id !== undefined) && new Set(ids).size === ids.length ? ids : null;
}

function toMaxima(grading: MockTask["grading"]): number[] {
  return (grading?.criteria ?? []).map((criterion) => criterion.points ?? 0);
}

/** Whether every criterion maximum of `read` has its own match among `stored`'s. */
function isAmongMaxima({ read, stored }: { read: number[]; stored: number[] }): boolean {
  const left = [...stored];

  return read.every((points) => {
    const index = left.indexOf(points);
    return index !== -1 && left.splice(index, 1).length > 0;
  });
}

type Convention = NonNullable<NonNullable<MockTask["grading"]>["conventions"]>[number];

/**
 * An example in brackets ("(например: Q = cm∆T)") restates its rule; any other aside, such as an
 * exception, can narrow it, so only an example is left out when rules are compared.
 */
const EXAMPLE =
  /\s*\((?:например|напр\.|e\.g\.|for example|for instance|por exemplo|por ejemplo|ex\.|par exemple|z\. ?b\.|ad esempio|zum beispiel)[^()]*\)/gu;

const SENTENCE_END = /(?<=[.!?])\s+/u;

/** Without its final stop, which a quote cut where an example begins leaves out. */
function toSentences(text: string): string[] {
  return text
    .split(SENTENCE_END)
    .map((sentence) => sentence.trim().replace(/[.!?]+$/u, ""))
    .filter(Boolean);
}

/** A rule's sentences, as written and without its examples in brackets. */
function toWordings(text: string): Set<string>[] {
  const normalized = normalizeText(text);

  return [normalized, normalized.replaceAll(EXAMPLE, "")].map(
    (wording) => new Set(toSentences(wording)),
  );
}

/**
 * One reading may quote a rule without its example in brackets, or one sentence of a paragraph
 * another reading kept whole. A rule covers another only when it states each of its sentences
 * whole, so an exception never stands in for the general rule it narrows.
 */
export function coversConvention({ fuller, rule }: { fuller: string; rule: string }): boolean {
  const sentences = toSentences(normalizeText(rule));
  return toWordings(fuller).some((wording) => sentences.every((sentence) => wording.has(sentence)));
}

function addConvention(kept: Convention[], rule: Convention): Convention[] {
  if (kept.some((other) => coversConvention({ fuller: other.text, rule: rule.text }))) {
    return kept;
  }

  const covered = new Set(
    kept.filter((other) => coversConvention({ fuller: rule.text, rule: other.text })),
  );

  const index = kept.findIndex((other) => covered.has(other));

  return index === -1
    ? [...kept, rule]
    : kept.with(index, rule).filter((other) => !covered.has(other));
}

/**
 * Each reading confirms some of the notice's conventions, so a sheet keeps both readings' own, each
 * rule once in its fullest wording.
 */
function joinConventions(sheets: Convention[][]): Convention[] {
  return sheets.flat().reduce<Convention[]>((kept, rule) => addConvention(kept, rule), []);
}

type Grading = NonNullable<MockTask["grading"]>;

function criteriaFacts(sheet: Grading): number {
  return countFacts({ ...sheet, conventions: [] });
}

function withConventions({ kept, sheets }: { kept: Grading; sheets: MockTask["grading"][] }) {
  const conventions = joinConventions(sheets.map((sheet) => sheet?.conventions ?? []));
  return conventions.length > 0 ? { ...kept, conventions } : kept;
}

/**
 * A sheet whose criteria give other maxima is a correction. One whose maxima are all among the
 * stored sheet's read the same scale and the check dropped the rest, so the one that says more about
 * its criteria stays, with the conventions either reading confirmed.
 */
function keepStoredGrading({
  read,
  stored,
}: {
  read: MockTask["grading"];
  stored: MockTask["grading"];
}) {
  if (!read?.criteria.length || !stored) {
    const kept = read?.criteria.length ? read : (stored ?? read);
    return kept && withConventions({ kept, sheets: [read, stored] });
  }

  if (!isAmongMaxima({ read: toMaxima(read), stored: toMaxima(stored) })) {
    return read;
  }

  const richer = criteriaFacts(stored) > criteriaFacts(read) ? stored : read;

  return withConventions({ kept: richer, sheets: [read, stored] });
}

function keepStoredTask({ read, stored }: { read: MockTask; stored: MockTask }): MockTask {
  const grading = keepStoredGrading({ read: read.grading, stored: stored.grading });

  return { ...fillGaps({ read, stored }), ...(grading && { grading }) };
}

function isUnnumbered(task: MockTask): boolean {
  return task.officialIdentifier === undefined;
}

/** The stored tasks an unnumbered task stands for: those left of its points, its subjects among them. */
function findGroup({ left, task }: { left: MockTask[]; task: MockTask }): MockTask[] {
  if (task.points === undefined || left.some((candidate) => candidate.points === undefined)) {
    return [];
  }

  const group = left.filter(
    ({ points, subjects }) =>
      points === task.points &&
      (!subjects || !task.subjects || subjects.every((name) => task.subjects?.includes(name))),
  );

  const count = group.reduce((sum, candidate) => sum + candidate.count, 0);
  return count === task.count ? group : [];
}

/**
 * A reading can list tasks graded alike as one task without a number ("22 and 23 – 2 points"),
 * while the stored mock numbers each. Such a task gives its grading to the stored tasks of its points
 * and subjects when they hold exactly its count of answers; they keep their own number, key and
 * subjects, and one that matches no such group adds nothing. Null when a numbered task isn't stored.
 */
function keepStoredNumbers({ read, stored }: { read: MockTask[]; stored: MockTask[] }) {
  const numbered = read.filter((task) => !isUnnumbered(task));
  const byNumber = new Map(stored.map((task) => [task.officialIdentifier, task]));

  if (numbered.some((task) => !byNumber.has(task.officialIdentifier))) {
    return null;
  }

  const pairs: (readonly [MockTask, MockTask])[] = numbered.flatMap((task) => {
    const storedTask = byNumber.get(task.officialIdentifier);
    return storedTask ? [[storedTask, task] as const] : [];
  });

  const paired = new Set(pairs.map(([storedTask]) => storedTask));

  for (const task of read.filter((item) => isUnnumbered(item))) {
    const group = findGroup({ left: stored.filter((item) => !paired.has(item)), task });
    group.forEach((candidate) => paired.add(candidate));
    pairs.push(...group.map((candidate) => [candidate, task] as const));
  }

  const byStored = new Map(pairs);

  return stored.map((task) => {
    const readTask = byStored.get(task);

    if (!readTask) {
      return task;
    }

    if (!isUnnumbered(readTask)) {
      return keepStoredTask({ read: readTask, stored: task });
    }

    const grading = keepStoredGrading({ read: readTask.grading, stored: task.grading });
    return { ...task, ...(grading && { grading }) };
  });
}

function pairStoredTasks({ read = [], stored = [] }: { read?: MockTask[]; stored?: MockTask[] }) {
  const [readIds, storedIds] = [toIdentifiers(read), toIdentifiers(stored)];
  const numbered = storedIds && !readIds ? keepStoredNumbers({ read, stored }) : null;

  if (numbered) {
    return numbered;
  }

  if (!readIds || !storedIds) {
    return saysMore({ read, stored });
  }

  const order = readIds.length >= storedIds.length ? readIds : storedIds;
  const other = order === readIds ? storedIds : readIds;

  if (!other.every((id) => order.includes(id))) {
    return saysMore({ read, stored });
  }

  return order.flatMap((id) => {
    const [readTask, storedTask] = [read[readIds.indexOf(id)], stored[storedIds.indexOf(id)]];

    if (readTask && storedTask) {
      return [keepStoredTask({ read: readTask, stored: storedTask })];
    }

    return readTask ?? storedTask ?? [];
  });
}

function withOwnConventions(task: MockTask): MockTask {
  return task.grading
    ? { ...task, grading: withConventions({ kept: task.grading, sheets: [task.grading] }) }
    : task;
}

/**
 * Tasks pair by their official identifiers, when one reading's are among the other's: a task the
 * check dropped from one reading keeps its place, its key and its grading from the other. Each
 * task's sheet keeps each convention once, a stored task the re-read missed included.
 */
export function keepStoredTasks(tasks: { read?: MockTask[]; stored?: MockTask[] }): MockTask[] {
  return pairStoredTasks(tasks).map((task) => withOwnConventions(task));
}
