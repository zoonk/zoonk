import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type Citation } from "./blueprint-contract";
import { findNamesInDocument, isPassageInDocument, normalizeText } from "./passage-check";

export type ExtractionDocument = { official?: boolean; sourceId: string; text: string | null };

export type Passage = { document: number; passage: string };

type BlueprintSubject = BlueprintExtraction["subjects"][number];

const WORD_PATTERN = /[\p{L}\p{N}]+/gu;

const LIST_ITEM_PATTERN = /^(?:[•·▪◦‣●○■□*–-]|\d{1,2}[.)])\s+\S/u;

type PageLines = { lines: string[]; normalized: string[] };

let lastLines: { page: PageLines; text: string } | null = null;

function toPageLines(text: string): PageLines {
  if (lastLines?.text !== text) {
    const lines = text.split("\n").map((line) => line.trim());
    lastLines = { page: { lines, normalized: lines.map((line) => normalizeText(line)) }, text };
  }

  return lastLines.page;
}

/**
 * The line that introduces the list a quoted list item sits in, such as "Optional papers:" above
 * "• Geography": the item alone doesn't say what it lists, so the check couldn't tell it's part of
 * the exam. None when the page holds the item in more than one place, since it can't tell which
 * list the quote came from.
 */
function findListHeading({ passage, text }: { passage: string; text: string }): string | null {
  if (!LIST_ITEM_PATTERN.test(passage.trim())) {
    return null;
  }

  const target = normalizeText(passage);
  const { lines, normalized } = toPageLines(text);
  const at = normalized.indexOf(target);

  if (at === -1 || normalized.includes(target, at + 1)) {
    return null;
  }

  const heading = lines
    .slice(0, at)
    .findLast((line) => line.length > 0 && !LIST_ITEM_PATTERN.test(line));

  return heading ?? null;
}

function findPassageDocument({
  documents,
  passage,
}: {
  documents: ExtractionDocument[];
  passage: Passage;
}) {
  const document = documents[passage.document - 1];

  if (
    !document ||
    (document.text && !isPassageInDocument({ passage: passage.passage, text: document.text }))
  ) {
    return null;
  }

  return document;
}

function resolvePassage({
  documents,
  passage,
}: {
  documents: ExtractionDocument[];
  passage: Passage;
}): Citation[] {
  const document = findPassageDocument({ documents, passage });

  if (!document) {
    return [];
  }

  const heading = document.text
    ? findListHeading({ passage: passage.passage, text: document.text })
    : null;

  return [passage.passage, ...(heading ? [heading] : [])].map((quote) => ({
    passage: quote,
    sourceId: document.sourceId,
  }));
}

/** The name is in the document's own text, inside a passage quoted from it. */
function isNameQuoted({
  documents,
  name,
  passages,
}: {
  documents: ExtractionDocument[];
  name: string;
  passages: Passage[];
}): boolean {
  const names = [name];

  return passages.some((passage) => {
    const text = findPassageDocument({ documents, passage })?.text;

    if (!text) {
      return false;
    }

    return (
      findNamesInDocument({ names, text: passage.passage }).size > 0 &&
      findNamesInDocument({ names, text }).size > 0
    );
  });
}

export function toClaimSource({
  documents,
  passages,
}: {
  documents: ExtractionDocument[];
  passages: Passage[];
}): { citations: Citation[]; found: boolean } {
  const citations = passages.flatMap((passage) => resolvePassage({ documents, passage }));

  return {
    citations: [
      ...new Map(citations.map((citation) => [JSON.stringify(citation), citation])).values(),
    ],
    found: citations.length > 0,
  };
}

type FormatPassages = Pick<
  BlueprintExtraction["formats"][number],
  "countPassage" | "document" | "markingPassage"
>;

export function listMarkingPassages(format: FormatPassages): Passage[] {
  return format.markingPassage
    ? [{ document: format.document, passage: format.markingPassage }]
    : [];
}

export function listCountPassages(format: FormatPassages): Passage[] {
  return format.countPassage ? [{ document: format.document, passage: format.countPassage }] : [];
}

function listScoringPassages(
  scoring: NonNullable<BlueprintExtraction["mock"]>["scoring"] | undefined,
): Passage[] {
  if (!scoring) {
    return [];
  }

  return [
    ...(scoring.scale?.table?.passages ?? []),
    ...scoring.marking.flatMap((row) => row.passages),
    ...scoring.parts.flatMap((part) => part.passages),
    ...(scoring.totalMinimum?.passages ?? []),
    ...scoring.finalShares.flatMap((share) => share.passages),
  ];
}

export function listExtractionPassages(extraction: BlueprintExtraction): Passage[] {
  const { document, passage } = extraction.reusePolicy;

  return [
    ...extraction.subjects.flatMap((subject) => subject.passages),
    ...extraction.choiceGroups.flatMap((group) => [
      ...group.passages,
      ...group.fixedPicks.flatMap((pick) => pick.passages),
    ]),
    ...extraction.formats.flatMap((format) => [
      format,
      ...listMarkingPassages(format),
      ...listCountPassages(format),
    ]),
    ...(extraction.mock?.passages ?? []),
    ...listScoringPassages(extraction.mock?.scoring),
    ...(extraction.mock?.sections ?? []).flatMap((section) => [
      ...section.passages,
      ...section.tasks.flatMap((task) => task.passages),
    ]),
    ...extraction.edition.passages,
    ...extraction.rules,
    ...extraction.dates,
    ...extraction.topicFrequency,
    ...(extraction.testedLanguage ? [extraction.testedLanguage] : []),
    ...(document !== null && passage ? [{ document, passage }] : []),
  ].map((item) => ({ document: item.document, passage: item.passage }));
}

function toPassageKey({ document, passage }: Passage): string {
  return `${document}:${passage}`;
}

export function uniquePassages(passages: Passage[]): Passage[] {
  return [...new Map(passages.map((passage) => [toPassageKey(passage), passage])).values()];
}

export function listFoundPassages({
  documents,
  extraction,
}: {
  documents: ExtractionDocument[];
  extraction: BlueprintExtraction;
}): Passage[] {
  return uniquePassages(listExtractionPassages(extraction)).filter((passage) =>
    findPassageDocument({ documents, passage }),
  );
}

function namesPart({ name, passage }: { name: string; passage: string }): boolean {
  const words = new Set(name.match(WORD_PATTERN));

  return (
    words.size > 0 && findNamesInDocument({ names: [...words], text: passage }).size === words.size
  );
}

export function toPartPassages({
  found,
  name,
  own,
}: {
  found: Passage[];
  name: string;
  own: Passage[];
}): Passage[] {
  return uniquePassages([
    ...own,
    ...found.filter((passage) => namesPart({ name, passage: passage.passage })),
  ]);
}

function citedDocuments({
  documents,
  subject,
}: {
  documents: ExtractionDocument[];
  subject: BlueprintSubject;
}) {
  const cited = subject.passages.flatMap(
    (passage) => findPassageDocument({ documents, passage }) ?? [],
  );

  return [...new Set(cited)];
}

function statedTopics({ cited, topics }: { cited: ExtractionDocument[]; topics: string[] }) {
  const stated = new Set(
    cited.flatMap((document) =>
      document.text ? [...findNamesInDocument({ names: topics, text: document.text })] : [],
    ),
  );

  return topics.filter((topic) => stated.has(topic));
}

/**
 * Without searchable document text, topics rely on the model's reading. A topic is found in any of
 * the reading's documents: a syllabus PDF can cite the subject while only its web page writes the
 * formulas whole ("equazioni del tipo f(x) = a").
 */
export function findStatedTopics({
  documents,
  subject,
}: {
  documents: ExtractionDocument[];
  subject: BlueprintSubject;
}): string[] {
  const cited = citedDocuments({ documents, subject });

  return cited.some((document) => !document.text)
    ? subject.topics
    : statedTopics({ cited: documents, topics: subject.topics });
}

export function isInLearnerNotes({
  documents,
  subject,
}: {
  documents: ExtractionDocument[];
  subject: BlueprintSubject;
}) {
  if (isNameQuoted({ documents, ...subject })) {
    return true;
  }

  const cited = citedDocuments({ documents, subject });

  return (
    cited.every((document) => document.text) &&
    statedTopics({ cited, topics: subject.topics }).length > 0
  );
}

const TABLE_ROW = /^\s*\|/u;
const OPEN_FIRST_CELL = /^\s*\|\s*\|/u;
const MAX_ROW_TEXT = 2000;

function toRowBlock({ index, lines }: { index: number; lines: readonly string[] }): string {
  let start = index;

  while (
    start > 0 &&
    OPEN_FIRST_CELL.test(lines[start] ?? "") &&
    TABLE_ROW.test(lines[start - 1] ?? "")
  ) {
    start -= 1;
  }

  return lines.slice(start, index + 1).join("\n");
}

/**
 * A table row quoted alone can miss the cell naming its part, which a merged cell prints only on the
 * part's first row ("| Língua Portuguesa | 4 horas | Redação… |" then "|  |  | Resumo… |"), so a
 * row is cited whole, from the row that fills that cell.
 */
export function toTableRows({
  documents,
  passage,
}: {
  documents: ExtractionDocument[];
  passage: Passage;
}): Passage[] {
  const text = documents[passage.document - 1]?.text;
  const quote = normalizeText(passage.passage);

  if (!text || quote.length === 0) {
    return [passage];
  }

  const lines = text.split("\n");

  const rows = lines.flatMap((line, index) =>
    TABLE_ROW.test(line) && normalizeText(line).includes(quote)
      ? [{ document: passage.document, passage: toRowBlock({ index, lines }) }]
      : [],
  );

  const length = rows.reduce((total, row) => total + row.passage.length, 0);
  return rows.length > 0 && length <= MAX_ROW_TEXT ? rows : [passage];
}

/** Lines read from other parts of the reading back a claim only when they're in the documents. */
export function keepFound({
  found,
  passages,
}: {
  found: Passage[];
  passages: Passage[];
}): Passage[] {
  return passages.filter((passage) =>
    found.some((item) => item.document === passage.document && item.passage === passage.passage),
  );
}
