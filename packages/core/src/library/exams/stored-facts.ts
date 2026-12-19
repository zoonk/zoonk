import { type BlueprintContent, type Citation, type ExamStructure } from "./blueprint-contract";
import { keepOmittedDays } from "./blueprint-diff";
import { fillGaps, saysMore } from "./reading-merge";
import { keepStoredTasks } from "./stored-tasks";
import { keepSkippedTopics } from "./stored-topics";

type Hashes = Record<string, string>;
type KindedItem = { citation: Citation; kind?: string };
type Mock = NonNullable<ExamStructure["mock"]>;
type MockSection = Mock["sections"][number];

function isUnknownDay(day?: number | null): boolean {
  return day === null || day === undefined;
}

/**
 * A day only one reading confirmed is one the other's check refused, not a part on another day,
 * while no other part shares its kind and name, so parts of one name on two days never pair wrongly.
 */
function isSameDay({
  read,
  sections,
  stored,
}: {
  read: MockSection;
  sections: MockSection[];
  stored: MockSection;
}): boolean {
  const namesakes = sections.filter(
    (section) => section.kind === read.kind && section.name === read.name,
  );

  return (
    read.day === stored.day ||
    (namesakes.length === 1 && (isUnknownDay(read.day) || isUnknownDay(stored.day)))
  );
}

function isSameLayout({ read, stored }: { read: MockSection[]; stored: MockSection[] }): boolean {
  return (
    read.length > 0 &&
    read.length === stored.length &&
    read.every((section, index) => {
      const other = stored[index];

      return (
        other?.kind === section.kind &&
        other.name === section.name &&
        isSameDay({ read: section, sections: stored, stored: other })
      );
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

function hasSameAnnexes({ read, stored }: { read?: Hashes; stored?: Hashes }): boolean {
  if (!read || !stored) {
    return false;
  }

  const ids = Object.keys(read);
  return ids.length === Object.keys(stored).length && ids.every((id) => read[id] === stored[id]);
}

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
      subjects: keepSkippedTopics({
        read: read.structure.subjects,
        stored: stored.structure.subjects,
      }),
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
