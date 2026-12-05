import { type PartNumbersFinding, type PartPair } from "@zoonk/ai/tasks/research/find-part-numbers";
import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { type BlueprintContent, type Citation, type PartNumbers } from "./blueprint-contract";
import { type ExtractionDocument } from "./blueprint-passages";
import { findQuotedStretches, statesNumber } from "./passage-check";
import { isQualifyingSubject } from "./subject-shares";

type Structure = BlueprintContent["structure"];
type Subject = Structure["subjects"][number];
type Pair = { part: string; subject: Subject };
type Stated = PartNumbersFinding["questions"];

/** Numbers per part only matter when a subject sits in two parts that count. */
const MIN_PARTS = 2;

function listScoredParts(structure: Structure) {
  return structure.mock?.scoring.parts ?? [];
}

function isQualifyingPart({ part, structure }: { part: string; structure: Structure }): boolean {
  return listScoredParts(structure).some((scored) => scored.qualifying && scored.name === part);
}

/** A subject that is a scored test of its own, such as a redação, has its numbers on that test. */
function isOwnTest({ structure, subject }: { structure: Structure; subject: Subject }): boolean {
  return listScoredParts(structure).some((scored) => scored.name === subject.name);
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

const LABEL_PATTERN = /\((?<label>[^()]+)\)\s*$/u;
const PIECE_SEPARATOR = /\s*(?::|\s[-–—]\s)\s*/u;

/**
 * How the page may write a part: "Alan Yeterlilik Testleri (AYT)", its name or its label, and each
 * piece of "2ª Fase: Prova de Conhecimentos Específicos".
 */
function listPartWritings(part: string): string[] {
  const label = LABEL_PATTERN.exec(part)?.groups?.label?.trim() ?? "";
  const name = part.replace(LABEL_PATTERN, "").trim();
  const pieces = name.split(PIECE_SEPARATOR);
  const writings = [part, name, label, ...(pieces.length > 1 ? pieces : [])];

  return [...new Set(writings.map((writing) => writing.trim()))].filter(
    (writing) => writing.length > 0,
  );
}

function listSubjectNames(subject: Subject): string[] {
  return [subject.name, subject.shortName ?? ""].filter((name) => name.length > 0);
}

/**
 * Each way of writing a part that names only that part and no subject, since a test named after its
 * subject (a redação) is read as the subject.
 */
function mapPartWritings(structure: Structure): Map<string, string> {
  const subjectNames = new Set(
    structure.subjects
      .flatMap((subject) => listSubjectNames(subject))
      .map((name) => normalizeString(name)),
  );

  const parts = new Set([
    ...structure.subjects.flatMap((subject) => listSubjectGroups(subject)),
    ...listScoredParts(structure).map((scored) => scored.name),
  ]);

  const owners = Map.groupBy(
    [...parts].flatMap((part) =>
      listPartWritings(part)
        .filter((writing) => !subjectNames.has(normalizeString(writing)))
        .map((writing) => ({ part, writing })),
    ),
    ({ writing }) => writing,
  );

  return new Map(
    [...owners].flatMap(([writing, items]) => {
      const named = new Set(items.map((item) => item.part));
      const [only] = named;
      return named.size === 1 && only ? [[writing, only]] : [];
    }),
  );
}

type Reader = {
  /** The names of the subjects each part is asked about, normalized. */
  asked: ReadonlyMap<string, ReadonlySet<string>>;
  documents: readonly ExtractionDocument[];
  names: readonly string[];
  writings: ReadonlyMap<string, string>;
};

type Entry = { entry: string; lead: string; line: number; name: string };

/**
 * The text that holds the entry's number: the entry, and the number before its name ("12 questões
 * de Linguagens") unless the line names another subject the part asks, since "24 questões de
 * Física, Química e Biologia" counts them together.
 */
function listNumberText({
  entries,
  index,
  others,
}: {
  entries: readonly Entry[];
  index: number;
  others: ReadonlySet<string>;
}): string[] {
  const entry = entries[index];

  if (!entry) {
    return [];
  }

  const isShared = entries.some(
    (other, at) =>
      at !== index && other.line === entry.line && others.has(normalizeString(other.name)),
  );

  return isShared ? [entry.entry] : [entry.entry, entry.lead];
}

/**
 * The part a subject's entry sits in: the nearest part the quote names before it, else a part named
 * right after it ("Physics: 14 questions in Paper 2"), else the nearest part the page names before
 * the quote, such as its table's title.
 */
function findEntryPart({
  before,
  entries,
  index,
  writings,
}: {
  before: readonly string[];
  entries: readonly { name: string }[];
  index: number;
  writings: ReadonlyMap<string, string>;
}): string | null {
  const partOf = (name: string | undefined) => (name ? (writings.get(name) ?? null) : null);

  return (
    entries
      .slice(0, index)
      .map((entry) => partOf(entry.name))
      .findLast(Boolean) ??
    partOf(entries[index + 1]?.name) ??
    before.map((name) => partOf(name)).findLast(Boolean) ??
    null
  );
}

/**
 * The citation of a number whose passage the page holds with the number in the subject's own entry
 * and in the pair's part, so a number beside another subject or under another part can't become
 * this pair's.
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
  const others = new Set([...asked].filter((name) => !own.has(name)));

  const stretches = findQuotedStretches({
    names: reader.names,
    passage: stated.passage,
    text: document.text,
  });

  const holds = stretches.some(({ before, entries }) =>
    entries.some(
      (entry, index) =>
        own.has(normalizeString(entry.name)) &&
        listNumberText({ entries, index, others }).some((passage) =>
          statesNumber({ passage, value: stated.value }),
        ) &&
        findEntryPart({ before, entries, index, writings: reader.writings }) === pair.part,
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

/**
 * Its numbers as the findings state them and the page shows them; the part its `questions` already
 * counts keeps only its points. Null when nothing checks.
 */
function toPartNumbers({
  findings,
  pair,
  reader,
}: {
  findings: readonly PartNumbersFinding[];
  pair: Pair;
  reader: Reader;
}): PartNumbers | null {
  const countsQuestions = pair.subject.group === pair.part;

  const questions = countsQuestions
    ? null
    : findChecked({
        pair,
        reader,
        stated: findings
          .map((finding) => finding.questions)
          .filter((item) => isQuestionCount(item)),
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

  const asked = new Map(
    [...Map.groupBy(pairs, (pair) => pair.part)].map(([part, items]) => [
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
