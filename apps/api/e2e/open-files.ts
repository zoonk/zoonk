import { readFile } from "node:fs/promises";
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

/**
 * The first table of each file the words name, or null when they name none. What opens these files
 * can work from source and fail once it's built, so the built API's own run opens them here.
 */
export async function readNamedFiles(words: string): Promise<string[] | null> {
  const names = Object.keys(TYPES).filter((name) => words.includes(name));
  return names.length > 0 ? Promise.all(names.map((name) => readFirstTable(name))) : null;
}
