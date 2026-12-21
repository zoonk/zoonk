import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { THEMATIC_BASE_MAP_IDS } from "@zoonk/ai/tasks/visuals/visual-schema";
import { activityBaseMaps } from "@zoonk/core/library/activities/base-maps";
import { MAP_SOURCES } from "./map-sources";
import { renderMap } from "./render-map";

const OUTPUT = join(import.meta.dirname, "../../src/library/activities/base-maps/generated");
const KILOBYTE = 1024;

const index: Record<string, unknown> = {};
const selectable: Record<string, unknown> = {};
const practiceMaps: ReadonlySet<string> = new Set([...THEMATIC_BASE_MAP_IDS, "world-continents"]);

const PERCENT = 100;

function span(start: number, length: number, total: number) {
  const low = Math.round((PERCENT * start) / total);
  const high = Math.round((PERCENT * (start + length)) / total);
  return low === high ? `${low}%` : `${low}–${high}%`;
}

function aliasesFor(id: string): string[] {
  if (id.startsWith("BR-") || id.startsWith("US-")) {
    return [id.slice(3)];
  }

  return id === "GB" ? ["UK"] : [];
}

for (const map of activityBaseMaps) {
  const drawing = renderMap(MAP_SOURCES[map.id]());

  const regions = drawing.regions.map(({ id, name, tone, box }) => ({
    aliases: aliasesFor(id),
    assignable: tone === "focus" && !id.startsWith("DISPUTED-") && !id.startsWith("EXT-"),
    box,
    id,
    name: id.length === 2 ? (new Intl.DisplayNames("en", { type: "region" }).of(id) ?? name) : name,
  }));

  index[map.id] = {
    height: drawing.height,
    maxZoom: drawing.maxZoom,
    regions,
    width: drawing.width,
  };

  if (practiceMaps.has(map.id)) {
    selectable[map.id] = regions
      .filter((region) => region.assignable || map.id === "world-continents")
      .toSorted((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
      .map(({ aliases, box, id, name }, order) => ({
        aliases,
        id,
        name,
        position: `${order + 1} · X ${span(box.x, box.width, drawing.width)} · Y ${span(box.y, box.height, drawing.height)}`,
      }));
  }

  const json = JSON.stringify(drawing);
  writeFileSync(join(OUTPUT, `${map.id}.json`), `${json}\n`);

  process.stdout.write(
    `${map.id}: ${drawing.regions.length} regions, ${Math.round(json.length / KILOBYTE)} KB\n`,
  );
}

writeFileSync(join(OUTPUT, "index.json"), `${JSON.stringify(index)}\n`);
const choices = `${JSON.stringify(selectable)}\n`;
writeFileSync(join(OUTPUT, "selectable.json"), choices);

writeFileSync(
  join(
    import.meta.dirname,
    "../../../../apps/apple/ZoonkCore/Sources/ZoonkCore/Activities/map-regions.json",
  ),
  choices,
);
