import { createHash } from "node:crypto";
import { readDataGrids } from "@zoonk/core/library/data-tables/data-grids";
import { parseDocument } from "@zoonk/core/library/sources/parse-document";

type File = { base64: string; contentType: string };

function hash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

async function openFileStep({ base64, contentType }: File) {
  "use step";

  const bytes = () => new Uint8Array(Buffer.from(base64, "base64"));

  const text = await parseDocument({ bytes: bytes(), contentType, topic: "data" }).then(
    (parsed) => `${(parsed.text ?? "").length} ${hash(parsed)}`,
    (error: unknown) => `FAILED ${String(error).slice(0, 200)}`,
  );

  const tables = await readDataGrids({ bytes: bytes(), contentType }).then(
    (grids) => `${grids.length} ${hash(grids)}`,
    (error: unknown) => `FAILED ${String(error).slice(0, 200)}`,
  );

  return { tables, text };
}

export async function openFileWorkflow(file: File) {
  "use workflow";
  return openFileStep(file);
}
