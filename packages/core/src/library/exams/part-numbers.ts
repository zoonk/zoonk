import { type PartNumbersFinding, type PartPair } from "@zoonk/ai/tasks/research/find-part-numbers";
import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { isWrittenSubject } from "../../exams/mocks/written-subject";
import { type BlueprintContent, type Citation, type PartNumbers } from "./blueprint-contract";
import { type ExtractionDocument } from "./blueprint-passages";
import {
  type NumberPlace,
  isLabeled,
  lineAt,
  listCounts,
  listJoinedNames,
  placeNumber,
} from "./part-number-layout";
import { listScoredParts, listSubjectNames, mapPartWritings } from "./part-writings";
import {
  type PageName,
  type QuotedEntry,
  type QuotedStretch,
  type Span,
  findQuotedStretches,
  findStatedNumbers,
} from "./passage-check";
import { isQualifyingSubject } from "./subject-shares";

type Structure = BlueprintContent["structure"];
type Subject = Structure["subjects"][number];
type Pair = { part: string; subject: Subject };
type Stated = PartNumbersFinding["questions"];

/** Numbers per part only matter when a subject sits in two parts that count. */
const MIN_PARTS = 2;

function isQualifyingPart({ part, structure }: { part: string; structure: Structure }): boolean {
  return listScoredParts(structure).some((scored) => scored.qualifying && scored.name === part);
}

/**
 * A written test scored on its own, such as a redação, has its numbers on that test. A scored entry
 * named for an objective subject, such as its own minimum, doesn't make it one.
 */
function isOwnTest({ structure, subject }: { structure: Structure; subject: Subject }): boolean {
  const names = new Set(listSubjectNames(subject).map((name) => normalizeString(name)));

  return (
    listScoredParts(structure).some((scored) => names.has(normalizeString(scored.name))) &&
    isWrittenSubject({ structure, subject })
  );
}

function listPairs(structure: Structure): Pair[] {
  return structure.subjects.flatMap((subject) => {
    if (isQualifyingSubject({ structure, subject }) || isOwnTest({ structure, subject })) {
      return [];
    }

    const parts = listSubjectGroups(subject).filter(
      (part) => !isQualifyingPart({ part, structure }),
    );

    return parts.length >= MIN_PARTS ? parts.map((part) => ({ part, subject })) : [];
  });
}

/** Each counted subject in each counted part that tests it, when it sits in two or more. */
export function listPartPairs(content: BlueprintContent): PartPair[] {
  return listPairs(content.structure).map(({ part, subject }) => ({ part, subject: subject.name }));
}

type Reader = {
  /** The names of the subjects in each part, normalized, but a test scored on its own (a redação). */
  asked: ReadonlyMap<string, ReadonlySet<string>>;
  documents: readonly ExtractionDocument[];
  names: readonly string[];
  writings: ReadonlyMap<string, string>;
};

/**
 * The nearest part the page names before the quote, such as its table's title, unless that line
 * names another part too, the way a header with a column per part does.
 */
function findHeadingPart({
  before,
  page,
  writings,
}: {
  before: readonly PageName[];
  page: string;
  writings: ReadonlyMap<string, string>;
}): string | null {
  const named = before.flatMap((name) => {
    const part = writings.get(name.name);
    return part ? [{ line: lineAt({ page, position: name.start }).start, part }] : [];
  });

  const nearest = named.at(-1);
  const onItsLine = named.filter((item) => item.line === nearest?.line);

  return nearest && onItsLine.every((item) => item.part === nearest.part) ? nearest.part : null;
}

/**
 * The part a subject's entry sits in: the nearest part the quote names before it, else a part named
 * right after it ("Physics: 14 questions in Paper 2"), else the part of the heading it sits under.
 */
function findEntryPart({
  index,
  page,
  stretch,
  writings,
}: {
  index: number;
  page: string;
  stretch: QuotedStretch;
  writings: ReadonlyMap<string, string>;
}): string | null {
  const { before, entries } = stretch;
  const partOf = (name: string | undefined) => (name ? (writings.get(name) ?? null) : null);

  return (
    entries
      .slice(0, index)
      .map((entry) => partOf(entry.name))
      .findLast(Boolean) ??
    partOf(entries[index + 1]?.name) ??
    findHeadingPart({ before, page, writings })
  );
}

/**
 * The text that may hold the entry's number: after its name, and before it on its own line, never
 * past its row. Up to the quote's end by default, or to `end`, such as the row's own end.
 */
function listNumberSpans(entry: QuotedEntry, end = entry.end): Span[] {
  return [
    { end: entry.start, start: entry.leadStart },
    { end: Math.min(end, entry.rowEnd), start: entry.nameEnd },
  ].filter((span) => span.end > span.start);
}

type EntryRead = {
  /** The part the entry sits in, which a table's column for each part overrides. */
  entryPart: string | null;
  entry: QuotedEntry;
  page: string;
  pair: Pair;
  reader: Reader;
  stated: NonNullable<Stated>;
};

/**
 * The entry writes the value in the pair's part, by its column when the table has one per part,
 * and beside the label the reading names when the entry holds several numbers in that part.
 */
function readsValue({ entry, entryPart, page, pair, reader, stated }: EntryRead): boolean {
  const place = (number: Span) => placeNumber({ number, page, writings: reader.writings });

  const isInPart = (placed: NumberPlace) =>
    (placed.part === undefined ? entryPart : placed.part) === pair.part;

  const spans = listNumberSpans(entry);

  // A quote that stops before the entry's other numbers still needs the label that sets it apart.
  const counts = listNumberSpans(entry, entry.rowEnd)
    .flatMap((span) => listCounts({ page, span }))
    .filter((count) => isInPart(place(count)));

  const needsLabel = new Set(counts.map((count) => count.text)).size > 1;

  return spans
    .flatMap((span) =>
      findStatedNumbers({ text: page.slice(span.start, span.end), value: stated.value }).map(
        (number) => ({ end: span.start + number.end, start: span.start + number.start }),
      ),
    )
    .some((number) => {
      const placed = place(number);
      return isInPart(placed) && (!needsLabel || isLabeled({ label: stated.label, place: placed }));
    });
}

/**
 * The citation of a number whose passage the page holds with the number in the subject's own entry
 * and in the pair's part, so a number beside another subject or under another part can't become
 * this pair's. A number the page gives the subject together with another subject of the part, in
 * the whole sentence or row the quote sits in, is theirs together and no one's alone.
 */
function checkStated({
  pair,
  reader,
  stated,
}: {
  pair: Pair;
  reader: Reader;
  stated: Stated;
}): Citation | null {
  const document = stated ? reader.documents[stated.document - 1] : undefined;

  if (!stated || !document?.text) {
    return null;
  }

  const own = new Set(listSubjectNames(pair.subject).map((name) => normalizeString(name)));
  const asked = reader.asked.get(pair.part) ?? new Set<string>();

  const { names, page, stretches } = findQuotedStretches({
    names: reader.names,
    passage: stated.passage,
    text: document.text,
  });

  const isShared = (entry: QuotedEntry) =>
    listJoinedNames({ index: names.findIndex((name) => name.start === entry.start), names, page })
      .map((name) => normalizeString(name))
      .some((name) => asked.has(name) && !own.has(name));

  const holds = stretches.some((stretch) =>
    stretch.entries.some(
      (entry, index) =>
        own.has(normalizeString(entry.name)) &&
        !isShared(entry) &&
        readsValue({
          entry,
          entryPart: findEntryPart({ index, page, stretch, writings: reader.writings }),
          page,
          pair,
          reader,
          stated,
        }),
    ),
  );

  return holds ? { passage: stated.passage, sourceId: document.sourceId } : null;
}

function isQuestionCount(stated: Stated): boolean {
  return stated !== null && Number.isInteger(stated.value) && stated.value >= 1;
}

function isPoints(stated: Stated): boolean {
  return stated !== null && stated.value > 0;
}

function findChecked({
  pair,
  reader,
  stated,
}: {
  pair: Pair;
  reader: Reader;
  stated: readonly Stated[];
}): { citation: Citation; value: number } | null {
  return (
    stated
      .map((item) => {
        const citation = checkStated({ pair, reader, stated: item });
        return citation && item ? { citation, value: item.value } : null;
      })
      .find(Boolean) ?? null
  );
}

/** Its numbers as the findings state them and the page shows them; null when nothing checks. */
function toPartNumbers({
  findings,
  pair,
  reader,
}: {
  findings: readonly PartNumbersFinding[];
  pair: Pair;
  reader: Reader;
}): PartNumbers | null {
  const questions = findChecked({
    pair,
    reader,
    stated: findings.map((finding) => finding.questions).filter((item) => isQuestionCount(item)),
  });

  const maxPoints = findChecked({
    pair,
    reader,
    stated: findings.map((finding) => finding.maxPoints).filter((item) => isPoints(item)),
  });

  const citation = questions?.citation ?? maxPoints?.citation;

  return citation
    ? {
        citation,
        maxPoints: maxPoints?.value ?? null,
        part: pair.part,
        questions: questions?.value ?? null,
      }
    : null;
}

/**
 * Writes each pair's checked numbers, by its number in `listPartPairs`, to its subject's
 * `partNumbers`. A subject none of whose numbers check is left without them.
 */
export function applyPartNumbers({
  content,
  documents,
  findings,
}: {
  content: BlueprintContent;
  documents: readonly ExtractionDocument[];
  findings: readonly PartNumbersFinding[];
}): BlueprintContent {
  const { structure } = content;
  const writings = mapPartWritings(structure);

  const pairs = listPairs(structure);

  const sharers = structure.subjects.filter((subject) => !isOwnTest({ structure, subject }));

  const memberships = sharers.flatMap((subject) =>
    listSubjectGroups(subject).map((part) => ({ part, subject })),
  );

  const asked = new Map(
    [...Map.groupBy(memberships, (item) => item.part)].map(([part, items]) => [
      part,
      new Set(
        items
          .flatMap((item) => listSubjectNames(item.subject))
          .map((name) => normalizeString(name)),
      ),
    ]),
  );

  const reader: Reader = {
    asked,
    documents,
    names: [
      ...new Set([
        ...structure.subjects.flatMap((subject) => listSubjectNames(subject)),
        ...writings.keys(),
      ]),
    ],
    writings,
  };

  const numbers = pairs.flatMap((pair, index) => {
    const own = findings.filter((finding) => finding.pair === index + 1);
    const found = toPartNumbers({ findings: own, pair, reader });
    return found ? [{ found, subject: pair.subject }] : [];
  });

  return {
    ...content,
    structure: {
      ...structure,
      subjects: structure.subjects.map((subject) => {
        const partNumbers = numbers
          .filter((item) => item.subject === subject)
          .map((item) => item.found);

        return partNumbers.length > 0 ? { ...subject, partNumbers } : subject;
      }),
    },
  };
}
