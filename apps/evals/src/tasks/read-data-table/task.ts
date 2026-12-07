import { readFile } from "node:fs/promises";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type DataObservation,
  dataObservationSchema,
} from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import {
  type DataTableDocument,
  type DataTableReading,
  type ReadDataTableParams,
  readDataTable,
} from "@zoonk/ai/tasks/data-tables/read-data-table";
import {
  checkCitedFacts,
  getCitedFactCheckModels,
} from "@zoonk/ai/tasks/research/check-cited-facts";
import {
  acceptedDataTableFacts,
  prepareDataTableConfirmation,
} from "@zoonk/core/library/data-tables/confirm-data-table";
import { readDataGrids } from "@zoonk/core/library/data-tables/data-grids";
import { parseDocument } from "@zoonk/core/library/sources/parse-document";
import { normalizeString } from "@zoonk/utils/string";
import { type ExpectedData, READ_TABLE_CASES, type ReadTableCase } from "./test-cases";

type ReadOutput = {
  accepted: boolean;
  observed: DataObservation[];
  checkerModel: string | null;
  reading: DataTableReading;
};

const FIXTURES = new URL("../../../data/data-tables/", import.meta.url);

async function readFixture(fixture: ReadTableCase["artifact"], role: DataTableDocument["role"]) {
  const bytes = await readFile(new URL(fixture.file, FIXTURES));
  const parsed = await parseDocument({ bytes, contentType: fixture.contentType, topic: "data" });
  return { bytes, document: { role, text: parsed.text ?? "", url: fixture.url } };
}

async function generate(
  input: ReadTableCase & Pick<ReadDataTableParams, "model" | "reasoning" | "useFallback">,
) {
  const [artifact, metadata] = await Promise.all([
    readFixture(input.artifact, "artifact"),
    input.metadata ? readFixture(input.metadata, "page") : null,
  ]);

  const tables = await readDataGrids({
    bytes: artifact.bytes,
    contentType: input.artifact.contentType,
  });

  const documents = [artifact.document, ...(metadata ? [metadata.document] : [])];
  const result = await readDataTable({ ...input, documents, tables });

  const prepared = prepareDataTableConfirmation({
    documents,
    reading: result.data,
    request: input.request,
    sourceHash: "frozen",
    sourceId: "frozen",
    tables,
  });

  const checked = prepared
    ? await checkCitedFacts({
        ...getCitedFactCheckModels(result.provenance.model),
        facts: prepared.facts,
      })
    : null;

  return {
    ...result,
    data: {
      accepted: Boolean(
        prepared &&
        checked &&
        acceptedDataTableFacts({ prepared, supportedIds: checked.data.supportedIds }),
      ),
      checkerModel: checked?.provenance.model ?? null,
      observed: prepared?.table.observations ?? [],
      reading: result.data,
    },
  };
}

function matches(row: DataObservation, expected: ExpectedData["rows"][number]): boolean {
  return (
    normalizeString(row.row).startsWith(normalizeString(expected.row)) &&
    (expected.status
      ? row.status === expected.status && row.value === null
      : row.status === "value") &&
    (expected.value === undefined || row.value === expected.value) &&
    (expected.printed === undefined || row.printed === expected.printed)
  );
}

const score: TaskScorer<ExpectedData> = ({ output, testCase }) => {
  const observed = JSON.parse(output) as ReadOutput;
  const observations = dataObservationSchema.array().parse(observed.observed);
  const expected = testCase.expected;

  if (expected?.rows.length === 0) {
    return createFixedScore({
      conclusion: observed.accepted ? "Admitted a table that should be rejected" : "Abstained",
      score: observed.accepted ? 6 : 10,
    });
  }

  const missing =
    expected?.rows.filter((row) => !observations.some((found) => matches(found, row))) ?? [];

  const enough = observations.length >= (expected?.minimum ?? expected?.rows.length ?? 0);
  const pass = observed.accepted && missing.length === 0 && enough;

  return createFixedScore({
    conclusion: pass
      ? "Verified the required source cells"
      : `Accepted: ${observed.accepted}. Missing or wrong: ${missing.map(({ row }) => row).join(", ")}. Count: ${observations.length}.`,
    score: pass ? 10 : 6,
  });
};

export const readDataTableTask: Task<ReadTableCase, ReadOutput, ExpectedData> = {
  description:
    "Read and independently verify the printed cell coordinates and caption of a frozen official table",
  generate,
  id: "read-data-table",
  name: "Read official data tables",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code materializes the publisher's cited values for lesson and question writers",
    reason: "A false acceptance gives a publisher credit for data it did not report",
    waits: "Lessons and sets prepared ahead",
  },
  score,
  testCases: READ_TABLE_CASES,
};
