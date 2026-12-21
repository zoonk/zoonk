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

const positions = [
  ["topLeft", "topCenter", "topRight"],
  ["middleLeft", "center", "middleRight"],
  ["bottomLeft", "bottomCenter", "bottomRight"],
] as const;

function third(fraction: number) {
  if (fraction < 1 / positions.length) {
    return 0;
  }

  return fraction < 2 / positions.length ? 1 : 2;
}

function aliasesFor(id: string): string[] {
  if (id.startsWith("BR-") || id.startsWith("US-")) {
    return [id.slice(3)];
  }

  return id === "GB" ? ["UK"] : [];
}

for (const map of activityBaseMaps) {
  const { centers, drawing } = renderMap(MAP_SOURCES[map.id]());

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
    const choices = regions
      .filter((region) => region.assignable || map.id === "world-continents")
      .map(({ aliases, id, name }) => {
        const center = centers.get(id);

        if (!center || !center.every((value) => Number.isFinite(value))) {
          throw new Error(`Missing center for ${map.id}/${id}`);
        }

        return { aliases, id, name, x: center[0] / drawing.width, y: center[1] / drawing.height };
      })
      .toSorted((a, b) => a.y - b.y || a.x - b.x);

    const groups = Map.groupBy(choices, ({ x, y }) => positions[third(y)][third(x)]);

    selectable[map.id] = positions.flat().flatMap((position) => {
      const group = groups.get(position) ?? [];

      return group.map(({ aliases, id, name }, order) => ({
        aliases,
        id,
        name,
        ordinal: group.length > 1 ? order + 1 : null,
        position,
      }));
    });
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
