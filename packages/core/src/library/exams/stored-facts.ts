import { type BlueprintContent, type Citation, type ExamStructure } from "./blueprint-contract";
import { keepOmittedDays } from "./blueprint-diff";

type Hashes = Record<string, string>;
type KindedItem = { citation: Citation; kind?: string };
type Mock = NonNullable<ExamStructure["mock"]>;
type MockSection = Mock["sections"][number];
type MockTask = NonNullable<MockSection["tasks"]>[number];

const NON_FACT_KEYS = new Set(["citation", "citations", "key", "scores"]);

export function countFacts(value: unknown): number {
  if (Array.isArray(value)) {
    return value.reduce<number>((sum, item) => sum + countFacts(item), 0);
  }

  if (value && typeof value === "object") {
    return Object.entries(value)
      .filter(([key]) => !NON_FACT_KEYS.has(key))
      .reduce((sum, [, item]) => sum + countFacts(item), 0);
  }

  return value === null || value === undefined || value === "" ? 0 : 1;
}

/** A part that can't be paired across two readings comes whole from the one that confirmed more of it. */
function saysMore<T>({ read, stored }: { read: T; stored: T }): T {
  return countFacts(stored) > countFacts(read) ? stored : read;
}

function isGap(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** The reading's own values, with what it left out taken from the other reading of the same notice. */
function fillGaps<T extends object>({ read, stored }: { read: T; stored: T }): T {
  const own = new Map(Object.entries(read));

  const gaps = Object.entries(stored).filter(
    ([key, value]) => !isGap(value) && isGap(own.get(key)),
  );

  return gaps.length > 0 ? { ...read, ...Object.fromEntries(gaps) } : read;
}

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

/**
 * A sheet whose criteria give other maxima is a correction. One whose maxima are all among the
 * stored sheet's read the same scale and the check dropped the rest, so the richer of the two stays.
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

  return isAmongMaxima({ read: toMaxima(read), stored: toMaxima(stored) })
    ? saysMore({ read, stored })
    : read;
}

function keepStoredTask({ read, stored }: { read: MockTask; stored: MockTask }): MockTask {
  const grading = keepStoredGrading({ read: read.grading, stored: stored.grading });

  return { ...fillGaps({ read, stored }), ...(grading && { grading }) };
}

/**
 * Tasks pair by their official identifiers, when one reading's are among the other's: a task the
 * check dropped from one reading keeps its place, its key and its grading from the other.
 */
function keepStoredTasks({ read = [], stored = [] }: { read?: MockTask[]; stored?: MockTask[] }) {
  const [readIds, storedIds] = [toIdentifiers(read), toIdentifiers(stored)];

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

function isSameLayout({ read, stored }: { read: MockSection[]; stored: MockSection[] }): boolean {
  return (
    read.length > 0 &&
    read.length === stored.length &&
    read.every(({ day, kind, name }, index) => {
      const other = stored[index];
      return other?.kind === kind && other.name === name && other.day === day;
    })
  );
}

/** Marking rows, parts and shares carry no identifiers, so each list comes whole from one reading. */
function keepStoredScoring({ read, stored }: { read: Mock["scoring"]; stored: Mock["scoring"] }) {
  if (read.method !== stored.method) {
    return saysMore({ read, stored });
  }

  const finalShares = saysMore({ read: read.finalShares, stored: stored.finalShares });
  const marking = saysMore({ read: read.marking, stored: stored.marking });
  const parts = saysMore({ read: read.parts, stored: stored.parts });

  return {
    ...fillGaps({ read, stored }),
    ...(finalShares && { finalShares }),
    ...(marking && { marking }),
    ...(parts && { parts }),
  };
}

/**
 * Each check drops some claims it should keep, and a different few each run, so two readings of one
 * notice each miss what the other confirmed. With the same parts (kind, name and day) in the same order, each part and
 * task keeps what this reading confirmed and takes what it missed from the stored one; parts that
 * don't line up come whole from the reading that confirmed more.
 */
function keepStoredMock({ read, stored }: { read: Mock | null; stored: Mock | null }) {
  if (!read || !stored || !isSameLayout({ read: read.sections, stored: stored.sections })) {
    return saysMore({ read, stored });
  }

  return {
    ...fillGaps({ read, stored }),
    // An adaptive claim the check didn't confirm is stored as false.
    adaptive: read.adaptive || stored.adaptive,
    scoring: keepStoredScoring({ read: read.scoring, stored: stored.scoring }),
    sections: read.sections.map((section, index) => {
      const storedSection = stored.sections[index] ?? section;
      const tasks = keepStoredTasks({ read: section.tasks, stored: storedSection.tasks });

      return {
        ...fillGaps({ read: section, stored: storedSection }),
        ...(tasks.length > 0 && { tasks }),
      };
    }),
  };
}

function kindOf(item: KindedItem): string {
  return item.kind ?? "other";
}

function keepLeftOutKinds<T extends KindedItem>({
  isCited,
  read,
  stored,
}: {
  isCited: (citation: Citation) => boolean;
  read: T[];
  stored: T[];
}): T[] {
  const readKinds = Map.groupBy(read, (item) => kindOf(item));
  const kept = stored.filter((item) => !readKinds.has(kindOf(item)) && isCited(item.citation));

  if (read.length === 0 || kept.length === 0) {
    return read;
  }

  const keptKinds = Map.groupBy(kept, (item) => kindOf(item));
  const kinds = new Set([...stored, ...read].map((item) => kindOf(item)));

  // In the stored order, so a kept item isn't reported as a change.
  return [...kinds].flatMap((kind) => readKinds.get(kind) ?? keptKinds.get(kind) ?? []);
}

/** Without hashes, the documents a reading stands on are unknown, so nothing counts as unchanged. */
function hasSameAnnexes({ read, stored }: { read?: Hashes; stored?: Hashes }): boolean {
  if (!read || !stored) {
    return false;
  }

  const ids = Object.keys(read);
  return ids.length === Object.keys(stored).length && ids.every((id) => read[id] === stored[id]);
}

/** Two readings of one notice: the notice and every document read beside it are unchanged. */
export function isSameNotice({
  read,
  stored,
}: {
  read: BlueprintContent;
  stored: BlueprintContent;
}): boolean {
  const { annexHashes, sourceHash } = read.edition;

  return (
    sourceHash !== null &&
    sourceHash === stored.edition.sourceHash &&
    hasSameAnnexes({ read: annexHashes, stored: stored.edition.annexHashes })
  );
}

function keepFromSameNotice({
  read,
  stored,
}: {
  read: BlueprintContent;
  stored: BlueprintContent;
}): BlueprintContent {
  return {
    ...read,
    edition: {
      ...read.edition,
      dates: saysMore({ read: read.edition.dates, stored: stored.edition.dates }),
    },
    structure: {
      ...read.structure,
      formats: saysMore({ read: read.structure.formats, stored: stored.structure.formats }),
      mock: keepStoredMock({ read: read.structure.mock, stored: stored.structure.mock }),
      rules: saysMore({ read: read.structure.rules, stored: stored.structure.rules }),
    },
  };
}

/**
 * A changed notice may have removed what its reading left out, and only formats, rules and dates
 * carry a passage to check that against; the mock's parts don't, so it's taken as read.
 */
function keepFromChangedNotice({
  isCited,
  read,
  stored,
}: {
  isCited: (citation: Citation) => boolean;
  read: BlueprintContent;
  stored: BlueprintContent;
}): BlueprintContent {
  const keep = <T extends KindedItem>(items: { read: T[]; stored: T[] }) =>
    keepLeftOutKinds({ isCited, ...items });

  return {
    ...read,
    edition: {
      ...read.edition,
      dates: keep({ read: read.edition.dates, stored: stored.edition.dates }),
    },
    structure: {
      ...read.structure,
      formats: keep({ read: read.structure.formats, stored: stored.structure.formats }),
      rules: keep({ read: read.structure.rules, stored: stored.structure.rules }),
    },
  };
}

/** A reading holds only what one extraction stated and one check confirmed that run. */
export function keepStoredFacts({
  isCited,
  read,
  stored,
}: {
  isCited: (citation: Citation) => boolean;
  read: BlueprintContent;
  stored: BlueprintContent;
}): BlueprintContent {
  const sameNotice = isSameNotice({ read, stored });

  const kept = sameNotice
    ? keepFromSameNotice({ read, stored })
    : keepFromChangedNotice({ isCited, read, stored });

  const provisional = read.edition.expectedFrom?.dates;

  if (!provisional?.length) {
    return withDatesGrouping({ kept, read, stored });
  }

  const sameYear = read.edition.year === null || read.edition.year === stored.edition.year;

  const stated =
    sameNotice && sameYear
      ? keepOmittedDays({ current: stored.edition, next: read.edition })
      : read.edition.dates;

  const dates = keepLeftOutKinds({
    isCited,
    read: [...stated, ...provisional],
    stored: stored.edition.dates,
  }).filter((day) => !provisional.includes(day));

  return withDatesGrouping({
    kept: { ...kept, edition: { ...kept.edition, dates } },
    read,
    stored,
  });
}

/** Whether each test date is its own sitting is read with the dates, so it stays with them. */
function withDatesGrouping({
  kept,
  read,
  stored,
}: {
  kept: BlueprintContent;
  read: BlueprintContent;
  stored: BlueprintContent;
}): BlueprintContent {
  const keepsStoredTestDates = kept.edition.dates.some(
    (date) => date.kind === "exam" && !read.edition.dates.includes(date),
  );

  return keepsStoredTestDates
    ? {
        ...kept,
        edition: { ...kept.edition, oneDatePerCandidate: stored.edition.oneDatePerCandidate },
      }
    : kept;
}
