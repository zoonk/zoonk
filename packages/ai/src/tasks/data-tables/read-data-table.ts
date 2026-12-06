import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { type DataTableSearchRequest } from "./find-data-table";
import systemPrompt from "./read-data-table.prompt.md";

// Terra recovered both Census exports and led on confirmed readings. Haiku was the strongest low-cost alternate. Eval: results/read-data-table.
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const MAX_ROWS_SHOWN = 250;
const MAX_GRID_CHARACTERS = 70_000;
const MAX_CELL_CHARACTERS = 120;
const MAX_DOCUMENT_CHARACTERS = 15_000;

const positionSchema = z.object({ column: z.int().nonnegative(), row: z.int().nonnegative() });

const schema = z.object({
  categorical: z.boolean(),
  columnHeaderRows: z.array(z.int().nonnegative()),
  found: z.boolean(),
  geography: z.string().nullable(),
  measure: z.string(),
  observations: z.array(positionSchema),
  passages: z.object({
    period: z.string(),
    population: z.string().nullable(),
    publication: z.string(),
    table: z.string(),
  }),
  period: z.string(),
  population: z.string().nullable(),
  publication: z.string(),
  rowHeaderColumns: z.array(z.int().nonnegative()),
  table: z.int().nonnegative(),
  title: z.string(),
  unit: z.string().nullable(),
  url: z.string().nullable(),
});

/** Positions are row and column numbers in `tables[table]`; passages are copied from `documents`. */
export type DataTableReading = z.infer<typeof schema>;

/** One table of the artifact, as printed: `covered` marks a position a merged cell covers after its first. */
type DataTableGrid = { kind: string; rows: { covered: boolean; printed: string }[][] };

export type DataTableDocument = { role: "artifact" | "page"; text: string; url: string };

export type ReadDataTableParams = {
  request: DataTableSearchRequest;
  tables: DataTableGrid[];
  documents: DataTableDocument[];
  useFallback?: boolean;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  analytics?: AiGenerationContext;
  privateInput?: boolean;
};

function formatCell({
  cell,
  column,
}: {
  cell: DataTableGrid["rows"][number][number];
  column: number;
}): string {
  return `c${column}=${cell.covered ? "^" : cell.printed.slice(0, MAX_CELL_CHARACTERS)}`;
}

function formatGrid({
  grid,
  index,
  maxCharacters,
}: {
  grid: DataTableGrid;
  index: number;
  maxCharacters: number;
}): string {
  const shown: string[] = [];
  let characters = 0;

  for (const [rowIndex, row] of grid.rows.slice(0, MAX_ROWS_SHOWN).entries()) {
    const text = `r${rowIndex}: ${row.map((cell, column) => formatCell({ cell, column })).join(" | ")}`;
    characters += text.length;

    if (characters > maxCharacters) {
      break;
    }

    shown.push(text);
  }

  const hidden = grid.rows.length - shown.length;

  return [
    `TABLE ${index} (${grid.kind}, ${grid.rows.length} rows)`,
    ...shown,
    hidden > 0 && `(${hidden} more rows not shown)`,
  ]
    .filter(Boolean)
    .join("\n");
}

function formatDocuments(documents: readonly DataTableDocument[]): string {
  return documents
    .map(
      (document) =>
        `[${document.role}] ${document.url}\n${document.text.slice(0, MAX_DOCUMENT_CHARACTERS)}`,
    )
    .join("\n\n");
}

/** Positions only: code reads every printed value from the cells and checks every passage. */
export async function readDataTable({
  analytics,
  documents,
  model = defaultModel,
  privateInput = false,
  reasoning,
  request,
  serviceTier,
  tables,
  useFallback = true,
}: ReadDataTableParams) {
  const userPrompt = formatUntrustedInput({
    DOCUMENTS: formatDocuments(documents),
    REQUEST: JSON.stringify(request, null, 2),
    TABLES: tables
      .map((grid, index) =>
        formatGrid({ grid, index, maxCharacters: MAX_GRID_CHARACTERS / tables.length }),
      )
      .join("\n\n"),
  });

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: !privateInput,
    systemPrompt,
    task: "read-data-table",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
