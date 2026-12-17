import { type ExamStructure } from "./blueprint-contract";
import { normalizeText } from "./passage-check";
import { fillGaps, saysMore } from "./reading-merge";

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

/** Each reading confirms some of the notice's conventions, so a sheet keeps both readings' own. */
function joinConventions(sheets: Convention[][]): Convention[] {
  const seen = new Set<string>();

  return sheets.flat().filter(({ citation, text }) => {
    const keys = [text, citation.passage].map((value) => normalizeText(value));
    const isNew = keys.every((key) => !seen.has(key));
    keys.forEach((key) => seen.add(key));
    return isNew;
  });
}

/**
 * A sheet whose criteria give other maxima is a correction. One whose maxima are all among the
 * stored sheet's read the same scale and the check dropped the rest, so the richer of the two stays,
 * with the conventions either reading confirmed.
 */
function keepStoredGrading({
  read,
  stored,
}: {
  read: MockTask["grading"];
  stored: MockTask["grading"];
}) {
  if (!read?.criteria.length || !stored) {
    return read?.criteria.length ? read : (stored ?? read);
  }

  if (!isAmongMaxima({ read: toMaxima(read), stored: toMaxima(stored) })) {
    return read;
  }

  const richer = saysMore({ read, stored });
  const conventions = joinConventions([read.conventions ?? [], stored.conventions ?? []]);

  return conventions.length > 0 ? { ...richer, conventions } : richer;
}

function keepStoredTask({ read, stored }: { read: MockTask; stored: MockTask }): MockTask {
  const grading = keepStoredGrading({ read: read.grading, stored: stored.grading });

  return { ...fillGaps({ read, stored }), ...(grading && { grading }) };
}

function isUnnumbered(task: MockTask): boolean {
  return task.officialIdentifier === undefined;
}

function pairsWith({ read, stored }: { read: MockTask; stored: MockTask }): boolean {
  return isUnnumbered(read)
    ? read.points !== undefined && stored.points === read.points
    : stored.officialIdentifier === read.officialIdentifier;
}

/**
 * A reading can list tasks graded alike as one task without a number ("22 and 23 – 2 points"),
 * while the stored mock numbers each. Such a task pairs with the stored tasks of its points when
 * exactly its count of them is left, and gives each its grading; they keep their own number, key and
 * subjects. Null when any task doesn't pair that way.
 */
function keepStoredNumbers({ read, stored }: { read: MockTask[]; stored: MockTask[] }) {
  const left = new Set(stored);

  const ordered = [
    ...read.filter((task) => !isUnnumbered(task)),
    ...read.filter((task) => isUnnumbered(task)),
  ];

  const pairs = ordered.map((task) => {
    const matched = [...left].filter((candidate) => pairsWith({ read: task, stored: candidate }));
    const count = isUnnumbered(task) ? task.count : 1;

    if (matched.length !== count) {
      return null;
    }

    matched.forEach((candidate) => left.delete(candidate));
    return matched.map((candidate) => [candidate, task] as const);
  });

  if (pairs.some((pair) => pair === null)) {
    return null;
  }

  const byStored = new Map(pairs.flatMap((pair) => pair ?? []));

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

/**
 * Tasks pair by their official identifiers, when one reading's are among the other's: a task the
 * check dropped from one reading keeps its place, its key and its grading from the other.
 */
export function keepStoredTasks({
  read = [],
  stored = [],
}: {
  read?: MockTask[];
  stored?: MockTask[];
}) {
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
