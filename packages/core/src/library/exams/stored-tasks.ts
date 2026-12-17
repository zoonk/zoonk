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

/** Each reading confirms some of the notice's conventions, so a sheet keeps both readings' own. */
function joinConventions(sheets: Convention[][]): Convention[] {
  const seen = new Set<string>();

  return sheets.flat().filter(({ text }) => {
    const key = normalizeText(text);
    const isNew = !seen.has(key);
    seen.add(key);
    return isNew;
  });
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
    return read?.criteria.length ? read : (stored ?? read);
  }

  if (!isAmongMaxima({ read: toMaxima(read), stored: toMaxima(stored) })) {
    return read;
  }

  const criteriaFacts = (sheet: NonNullable<MockTask["grading"]>) =>
    countFacts({ ...sheet, conventions: [] });

  const richer = criteriaFacts(stored) > criteriaFacts(read) ? stored : read;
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
