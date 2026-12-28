import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * The states and provinces of every country, by ISO 3166-2 code, from Natural Earth (public
 * domain). Outlines keep only the detail a phone shows, since the source is many times larger.
 */
const SOURCE =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson";

/** Downloads them as a TopoJSON topology with one collection, `regions`. */
export async function downloadStates(): Promise<unknown> {
  const response = await fetch(SOURCE);

  if (!response.ok) {
    throw new Error(`Natural Earth answered ${response.status}`);
  }

  const folder = mkdtempSync(join(tmpdir(), "states-"));
  const input = join(folder, "states.geojson");
  const output = join(folder, "states.json");
  writeFileSync(input, await response.text());

  execFileSync(
    "pnpm",
    [
      "dlx",
      "mapshaper@0.8.32",
      input,
      "-filter",
      "/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(iso_3166_2)",
      "-each",
      "code=iso_3166_2",
      "-dissolve",
      "code",
      "-simplify",
      "weighted",
      "12%",
      "keep-shapes",
      "-clean",
      "-rename-layers",
      "regions",
      "-o",
      output,
      "format=topojson",
      "quantization=100000",
      "id-field=code",
    ],
    { stdio: "inherit" },
  );

  return JSON.parse(readFileSync(output, "utf8"));
}
