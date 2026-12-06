import { THEMATIC_BASE_MAP_IDS } from "@zoonk/ai/tasks/visuals/visual-schema";
import { activityBaseMaps } from "@zoonk/core/library/activities/base-maps";
import { beforeAll, describe, expect, it } from "vitest";
import { BRAZIL_REGION_STATES } from "../../../../scripts/base-maps/brazil-regions";
import { BRAZIL_STATES } from "../../../../scripts/base-maps/map-names";
import { baseMapIndex } from "./base-map-index";
import { projectPlace } from "./base-map-projection";
import { getBaseMapView } from "./base-map-view";
import { loadBaseMap } from "./load-base-map";

const MODULE_LOAD_TIMEOUT_MS = 10_000;

async function loadEveryDrawing() {
  await Promise.all(activityBaseMaps.map((map) => loadBaseMap(map.id)));
}

describe("base map drawings", () => {
  beforeAll(loadEveryDrawing, MODULE_LOAD_TIMEOUT_MS);

  it.each(activityBaseMaps.map((map) => map.id))("draws every part of %s", async (id) => {
    const map = activityBaseMaps.find((item) => item.id === id);
    const drawing = await loadBaseMap(id);

    expect(drawing?.regions.length).toBeGreaterThan(0);

    for (const area of map?.areas ?? []) {
      const center = {
        latitude: (area.south + area.north) / 2,
        longitude: (area.west + area.east) / 2,
      };

      const point = drawing ? projectPlace(drawing.projection, center) : null;

      expect(point?.x).toBeGreaterThanOrEqual(0);
      expect(point?.x).toBeLessThanOrEqual(drawing?.width ?? 0);
      expect(point?.y).toBeGreaterThanOrEqual(0);
      expect(point?.y).toBeLessThanOrEqual(drawing?.height ?? 0);
    }
  });

  it("puts a place where the map's own streets are", async () => {
    const soho = await loadBaseMap("london-1854");

    const pump = soho
      ? projectPlace(soho.projection, { latitude: 51.51334, longitude: -0.13667 })
      : null;

    const broadStreet = soho?.labels.find((label) => label.text === "Broad Street");

    expect(pump && broadStreet && Math.abs(pump.y - broadStreet.y)).toBeLessThan(40);
  });

  it("resolves an unknown map to nothing", async () => {
    await expect(loadBaseMap("paris-1789")).resolves.toBeNull();
  });
});

describe(getBaseMapView, () => {
  beforeAll(loadEveryDrawing, MODULE_LOAD_TIMEOUT_MS);

  it("draws the map with each place where the drawing puts it", async () => {
    const pump = { id: "pump", latitude: 51.51334, longitude: -0.13667 };
    const soho = await loadBaseMap("london-1854");
    const view = await getBaseMapView({ baseMapId: "london-1854", places: [pump] });
    const projected = soho ? projectPlace(soho.projection, pump) : null;

    expect(view?.baseMapId).toBe("london-1854");
    expect(view).not.toHaveProperty("regions");
    expect(view).not.toHaveProperty("projection");
    expect(view?.places).toStrictEqual([{ id: "pump", x: projected?.x, y: projected?.y }]);
  });

  it("leaves out a place its projection doesn't cover", async () => {
    const view = await getBaseMapView({
      baseMapId: "usa-states",
      places: [
        { id: "kansas", latitude: 38.5, longitude: -98 },
        { id: "paris", latitude: 48.86, longitude: 2.35 },
      ],
    });

    expect(view?.places.map((place) => place.id)).toStrictEqual(["kansas"]);
  });

  it("has no view of an unknown map", async () => {
    await expect(getBaseMapView({ baseMapId: "paris-1789", places: [] })).resolves.toBeNull();
  });
});

describe("base map index", () => {
  it.each(activityBaseMaps.map((map) => map.id))(
    "indexes every shape of %s exactly once",
    async (id) => {
      const drawing = await loadBaseMap(id);
      const index = baseMapIndex[id];

      expect(index).toBeDefined();
      expect(index?.maxZoom).toBe(drawing?.maxZoom);

      const ids = drawing?.regions.map((region) => region.id) ?? [];

      expect(ids.every(Boolean)).toBe(true);
      expect(new Set(ids).size).toBe(ids.length);
      expect(index?.regions.map((region) => region.id).toSorted()).toStrictEqual(ids.toSorted());

      expect(index?.regions.map((region) => region.box)).toStrictEqual(
        drawing?.regions.map((region) => region.box),
      );

      for (const region of index?.regions ?? []) {
        expect(Object.values(region.box).every((value) => Number.isFinite(value))).toBe(true);
        expect(region.box.width).toBeGreaterThanOrEqual(0);
        expect(region.box.height).toBeGreaterThanOrEqual(0);
      }

      expect(JSON.stringify(index)).not.toContain('"path"');
    },
  );

  it("has all thematic maps", () => {
    for (const id of THEMATIC_BASE_MAP_IDS) {
      expect(activityBaseMaps.some((map) => map.id === id)).toBe(true);
    }
  });

  it("composes every Brazilian state into one of five regions", async () => {
    const states = Object.values(BRAZIL_REGION_STATES).flat();

    expect(states).toHaveLength(27);
    expect(new Set(states).size).toBe(27);
    expect(states.toSorted()).toStrictEqual(Object.keys(BRAZIL_STATES).toSorted());

    const drawing = await loadBaseMap("brazil-regions");

    expect(drawing?.regions.map((region) => region.id).toSorted()).toStrictEqual([
      "BR-CO",
      "BR-N",
      "BR-NE",
      "BR-S",
      "BR-SE",
    ]);
  });

  it("keeps disputed geometries separate and unassignable", () => {
    expect(baseMapIndex.world?.regions.find((region) => region.id === "XK")?.assignable).toBe(true);

    for (const id of ["DISPUTED-NC", "DISPUTED-SL"]) {
      expect(baseMapIndex.world?.regions.find((region) => region.id === id)?.assignable).toBe(
        false,
      );
    }
  });
});
