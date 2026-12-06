import "server-only";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataTableSearchRequest } from "@zoonk/ai/tasks/data-tables/find-data-table";
import {
  type DataTableDocument,
  type DataTableReading,
} from "@zoonk/ai/tasks/data-tables/read-data-table";
import { type CitedFact } from "@zoonk/ai/tasks/research/check-cited-facts";
import { findNamesInDocument, isPassageExactlyInDocument } from "../exams/passage-check";
import { type DataGrid } from "./data-grids";
import { officialDataTableUrl } from "./load-data-table-artifact";
import { type DataTableCells, type ReplayedTable, replayDataTable } from "./replay-data-table";

const MAX_DOCUMENT_EVIDENCE = 10_000;

export type PreparedDataTable = {
  cells: DataTableCells;
  table: Omit<ConfirmedDataTable, "id">;
  facts: CitedFact[];
};

type ReadingInput = {
  documents: DataTableDocument[];
  reading: DataTableReading;
  request: DataTableSearchRequest;
};

function hasName({ name, text }: { name: string; text: string }): boolean {
  return findNamesInDocument({ names: [name], text }).has(name);
}

function hasQuote({
  documents,
  passage,
}: {
  documents: DataTableDocument[];
  passage: string;
}): boolean {
  return documents.some(({ text }) => isPassageExactlyInDocument({ passage, text }));
}

function publicationName({ period, publication }: DataTableReading): string {
  const trimmed = publication.trim();
  return trimmed.endsWith(` ${period}`) ? trimmed.slice(0, -1 - period.length) : trimmed;
}

function confirmedPublication({ reading, request }: ReadingInput): string {
  const edition = `${reading.publication} ${reading.period}`;

  return hasName({ name: edition, text: request.publication }) ? edition : reading.publication;
}

function populationIsCited({ documents, reading, request }: ReadingInput): boolean {
  const { passages, population } = reading;

  if (!population) {
    return request.population === null && passages.population === null;
  }

  return Boolean(
    passages.population &&
    hasName({ name: population, text: passages.population }) &&
    hasQuote({ documents, passage: passages.population }),
  );
}

function periodIsCited({ documents, reading }: ReadingInput): boolean {
  const { period, passages } = reading;

  return (
    hasName({ name: period, text: passages.period }) &&
    (hasQuote({ documents, passage: passages.period }) ||
      (/^\d{4}$/u.test(passages.period.trim()) &&
        documents.some(({ text }) => hasName({ name: passages.period, text }))))
  );
}

function hasCaptionEvidence(input: ReadingInput): boolean {
  const { documents, reading } = input;
  const { passages, title } = reading;

  return (
    hasName({ name: publicationName(reading), text: passages.publication }) &&
    periodIsCited(input) &&
    documents.some(({ text }) => hasName({ name: title, text })) &&
    [passages.publication, passages.table].every((passage) => hasQuote({ documents, passage })) &&
    populationIsCited(input)
  );
}

function toFact({
  documents,
  reading,
  replay,
  request,
}: ReadingInput & { replay: ReplayedTable }): CitedFact {
  const { passages } = reading;

  return {
    id: "data-table",
    passage: [
      ...documents.map(
        ({ role, text, url }) => `Fetched ${role}: ${url}\n${text.slice(0, MAX_DOCUMENT_EVIDENCE)}`,
      ),
      "Quoted caption and table identity:",
      passages.table,
      passages.publication,
      passages.population,
      passages.period,
      "Publisher's selected headers and rows:",
      ...replay.excerpt,
      "Cell selectors replayed from these rows:",
      replay.evidence,
    ]
      .filter(Boolean)
      .join("\n"),
    statement: [
      `These selected cells directly publish ${request.measure} by ${request.geography ?? "the displayed groups or times"}`,
      request.population && `for ${request.population}`,
      `in ${request.period}, from ${request.publisher}'s ${request.publication}`,
      `in the table "${reading.title}". Its publication is ${reading.publication}, its period is ${reading.period}`,
      reading.population && `and its population is ${reading.population}`,
      `The selected measure is "${reading.measure}"`,
      reading.geography && `for places at the level "${reading.geography}"`,
      reading.unit && `with unit ${reading.unit}`,
      ". The quoted caption describes this same artifact and its selected cells, with these row labels and exact printed values.",
      reading.categorical
        ? "These cells give the published category name for each row, rather than a numeric amount."
        : "The numbers are the requested published measure as printed, without any calculation.",
    ]
      .filter(Boolean)
      .join(" "),
  };
}

function chooseOfficialPage({ documents, reading, request }: ReadingInput): string | null {
  const publishedUrl = officialDataTableUrl({ request, url: reading.url });

  if (
    publishedUrl &&
    documents.some(({ text }) =>
      reading.url ? isPassageExactlyInDocument({ passage: reading.url, text }) : false,
    )
  ) {
    return publishedUrl;
  }

  return documents.find((document) => document.role === "page")?.url ?? documents[0]?.url ?? null;
}

export function prepareDataTableConfirmation({
  documents,
  reading,
  request,
  sourceHash,
  sourceId,
  tables,
}: ReadingInput & {
  sourceHash: string;
  sourceId: string;
  tables: DataGrid[];
}): PreparedDataTable | null {
  if (!reading.found || !hasCaptionEvidence({ documents, reading, request })) {
    return null;
  }

  const { table: replay } = replayDataTable({
    grids: tables,
    language: request.language,
    selection: reading,
  });

  const url = chooseOfficialPage({ documents, reading, request });
  const artifactUrl = documents.find((document) => document.role === "artifact")?.url;

  if (!replay || !url || !artifactUrl) {
    return null;
  }

  return {
    cells: {
      artifactUrl,
      categorical: reading.categorical,
      columnHeaderRows: reading.columnHeaderRows,
      observations: replay.selection.observations.map((position, index) => ({
        ...position,
        id: `o${index + 1}`,
      })),
      pageUrl: documents.find((document) => document.role === "page")?.url ?? null,
      rowHeaderColumns: reading.rowHeaderColumns,
      table: reading.table,
    },
    facts: [toFact({ documents, reading, replay, request })],
    table: {
      geography: reading.geography,
      language: request.language,
      measure: reading.measure,
      observations: replay.observations,
      period: reading.period,
      population: reading.population,
      publication: confirmedPublication({ documents, reading, request }),
      publisher: request.publisher,
      sourceHash,
      sourceId,
      title: reading.title,
      unit: reading.unit,
      url,
    },
  };
}

export function acceptedDataTableFacts({
  prepared,
  supportedIds,
}: {
  prepared: PreparedDataTable;
  supportedIds: readonly string[];
}): boolean {
  return prepared.facts.every(({ id }) => supportedIds.includes(id));
}
