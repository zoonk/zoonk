import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { activityBaseMaps } from "@zoonk/core/library/activities/base-maps";
import { MAP_SOURCES } from "./map-sources";
import { renderMap } from "./render-map";

const OUTPUT = join(import.meta.dirname, "../../src/library/activities/base-maps/generated");
const KILOBYTE = 1024;

const index: Record<string, unknown> = {};

function aliasesFor(id: string): string[] {
  if (id.startsWith("BR-") || id.startsWith("US-")) {
    return [id.slice(3)];
  }

  return id === "GB" ? ["UK"] : [];
}

for (const map of activityBaseMaps) {
  const drawing = renderMap(MAP_SOURCES[map.id]());

  index[map.id] = {
    height: drawing.height,
    maxZoom: drawing.maxZoom,
    regions: drawing.regions.map(({ id, name, tone, box }) => ({
      aliases: aliasesFor(id),
      assignable: tone === "focus" && !id.startsWith("DISPUTED-") && !id.startsWith("EXT-"),
      box,
      id,
      name:
        id.length === 2 ? (new Intl.DisplayNames("en", { type: "region" }).of(id) ?? name) : name,
    })),
    width: drawing.width,
  };

  const json = JSON.stringify(drawing);
  writeFileSync(join(OUTPUT, `${map.id}.json`), `${json}\n`);

  process.stdout.write(
    `${map.id}: ${drawing.regions.length} regions, ${Math.round(json.length / KILOBYTE)} KB\n`,
  );
}

writeFileSync(join(OUTPUT, "index.json"), `${JSON.stringify(index)}\n`);
