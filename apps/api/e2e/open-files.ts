import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readDataGrids } from "@zoonk/core/library/data-tables/data-grids";
import {
  CSV_CONTENT_TYPE,
  DOCX_CONTENT_TYPE,
  PDF_CONTENT_TYPE,
} from "@zoonk/core/library/sources/source-limits";

const FOLDER = "../../packages/core/src/library/data-tables/_test-fixtures";

const TYPES: Record<string, string> = {
  "towns.csv": CSV_CONTENT_TYPE,
  "towns.docx": DOCX_CONTENT_TYPE,
  "towns.pdf": PDF_CONTENT_TYPE,
  "towns.xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

async function readFirstTable(name: string): Promise<string> {
  const bytes = await readFile(join(/* turbopackIgnore: true */ process.cwd(), FOLDER, name));
  const [table] = await readDataGrids({ bytes, contentType: TYPES[name] ?? "" });
  return (table?.rows ?? []).map((row) => row.map((cell) => cell.printed).join(" ")).join(", ");
}

const NAMED = /open-files (?<id>[\da-f-]{36}): (?<names>.+)/u;

export function getOpenedFilesPath(id: string): string {
  return join(tmpdir(), `zoonk-opened-files-${id}`);
}

/**
 * Saves the first table of each file the words name, for the test that named them to read. What opens
 * these files can work from source and fail once it's built, so the built API's own run opens them.
 */
export async function openNamedFiles(words: string): Promise<void> {
  const { id, names } = NAMED.exec(words)?.groups ?? {};

  if (id && names) {
    const tables = await Promise.all(
      Object.keys(TYPES)
        .filter((name) => names.includes(name))
        .map((name) => readFirstTable(name)),
    );

    await writeFile(getOpenedFilesPath(id), JSON.stringify(tables));
  }
}
