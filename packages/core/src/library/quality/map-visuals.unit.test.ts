import { type MapVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { describe, expect, it } from "vitest";
import { baseMapIndex } from "../activities/base-maps/base-map-index";
import { getMapProblems } from "./map-problems";
import {
  formatThematicMapIds,
  mapAsList,
  normalizeMapVisual,
  resolveMapRegionId,
} from "./map-visuals";

function region(id: string, name: string, value: number | null = null) {
  return { id, name, value };
}

const REGIONS = {
  "BR-CO": "Centro-Oeste",
  "BR-N": "Norte",
  "BR-NE": "Nordeste",
  "BR-S": "Sul",
  "BR-SE": "Sudeste",
} as const;

type RegionId = keyof typeof REGIONS;

function regionsMap({
  classes,
  scale = "ranges",
  unit = "%",
}: {
  classes: { label: string; upTo: number | null; regions: [RegionId, number | null][] }[];
  scale?: MapVisual["scale"];
  unit?: string | null;
}): MapVisual {
  return {
    baseMapId: "brazil-regions",
    classes: classes.map((item) => ({
      label: item.label,
      regions: item.regions.map(([id, value]) => region(id, REGIONS[id], value)),
      upTo: item.upTo,
    })),
    kind: "map",
    scale,
    source: "IBGE, Censo 2022",
    title: "Analfabetismo por região, 2022",
    unit,
  };
}

function check(visual: MapVisual, language = "pt"): string[] {
  return getMapProblems({ language, visual: normalizeMapVisual({ language, visual }) });
}

describe(resolveMapRegionId, () => {
  it("accepts a code's spelling, a bare state code and UK, and leaves anything else as written", () => {
    expect(resolveMapRegionId({ baseMapId: "brazil-states", id: " sp " })).toBe("BR-SP");
    expect(resolveMapRegionId({ baseMapId: "brazil-states", id: "br-rj" })).toBe("BR-RJ");
    expect(resolveMapRegionId({ baseMapId: "usa-states", id: "TX" })).toBe("US-TX");
    expect(resolveMapRegionId({ baseMapId: "world", id: "uk" })).toBe("GB");
    expect(resolveMapRegionId({ baseMapId: "world", id: "Brazil" })).toBe("BRAZIL");
    expect(resolveMapRegionId({ baseMapId: "world", id: "BRA" })).toBe("BRA");
  });
});

describe(normalizeMapVisual, () => {
  it("places each value by the inclusive limits, so a value on a limit stays in the lower range", () => {
    const visual = regionsMap({
      classes: [
        {
          label: "Até 5%",
          regions: [
            ["BR-S", 3],
            ["BR-SE", 5],
            ["BR-N", 7],
          ],
          upTo: 5,
        },
        {
          label: "Mais de 5%",
          regions: [
            ["BR-NE", 14],
            ["BR-CO", 4],
          ],
          upTo: null,
        },
      ],
    });

    const normalized = normalizeMapVisual({ language: "pt", visual });

    expect(mapAsList({ locale: "pt", visual: normalized })).toStrictEqual([
      "Analfabetismo por região, 2022",
      "Até 5%: Centro-Oeste 4%, Sudeste 5%, Sul 3%",
      "Mais de 5%: Nordeste 14%, Norte 7%",
    ]);

    expect(getMapProblems({ language: "pt", visual: normalized })).toStrictEqual([]);
  });

  it("reverses a legend written from high to low and keeps an unnumbered legend's order", () => {
    const descending = regionsMap({
      classes: [
        { label: "Mais de 10%", regions: [["BR-NE", 14]], upTo: null },
        { label: "5% a 10%", regions: [["BR-N", 7]], upTo: 10 },
        {
          label: "Até 5%",
          regions: [
            ["BR-S", 3],
            ["BR-SE", 4],
            ["BR-CO", 5],
          ],
          upTo: 5,
        },
      ],
    });

    const normalized = normalizeMapVisual({ language: "pt", visual: descending });

    expect(normalized.classes.map((item) => item.label)).toStrictEqual([
      "Até 5%",
      "5% a 10%",
      "Mais de 10%",
    ]);

    const unnumbered = regionsMap({
      classes: [
        {
          label: "Muito alto",
          regions: [
            ["BR-S", null],
            ["BR-SE", null],
          ],
          upTo: null,
        },
        {
          label: "Alto",
          regions: [
            ["BR-CO", null],
            ["BR-N", null],
            ["BR-NE", null],
          ],
          upTo: null,
        },
      ],
      unit: "%",
    });

    const kept = normalizeMapVisual({ language: "pt", visual: unnumbered });

    expect(kept.classes.map((item) => item.label)).toStrictEqual(["Muito alto", "Alto"]);
    expect(kept.unit).toBeNull();
    expect(check(unnumbered)).toStrictEqual([]);
  });

  it("drops a region written twice word for word and sorts names in the lesson's language", () => {
    const visual = regionsMap({
      classes: [
        {
          label: "Destaque",
          regions: [
            ["BR-SE", null],
            ["BR-NE", null],
            ["BR-SE", null],
          ],
          upTo: null,
        },
      ],
      scale: "categories",
      unit: null,
    });

    const normalized = normalizeMapVisual({ language: "pt", visual });

    expect(normalized.classes[0]?.regions.map((item) => item.id)).toStrictEqual(["BR-NE", "BR-SE"]);

    expect(normalizeMapVisual({ language: "pt", visual: normalized })).toStrictEqual(normalized);
  });

  it("sends back a move that would empty a class instead of dropping its label", () => {
    const visual = regionsMap({
      classes: [
        {
          label: "Até 5%",
          regions: [
            ["BR-S", 3],
            ["BR-SE", 4],
            ["BR-CO", 5],
          ],
          upTo: 5,
        },
        { label: "5% a 10%", regions: [["BR-N", 12]], upTo: 10 },
        { label: "Mais de 10%", regions: [["BR-NE", 14]], upTo: null },
      ],
    });

    expect(check(visual)).toStrictEqual([
      expect.stringContaining('Norte\'s value 12 falls in "Mais de 10%", not "5% a 10%"'),
    ]);
  });
});

describe(getMapProblems, () => {
  it("names an id the map doesn't draw and lists that map's ids", () => {
    const visual: MapVisual = {
      ...regionsMap({ classes: [], scale: "categories", unit: null }),
      baseMapId: "brazil-states",
      classes: [
        {
          label: "Capital no litoral",
          regions: [region("BR-SP", "São Paulo"), region("Campinas", "Campinas")],
          upTo: null,
        },
      ],
    };

    const [unknown, list] = check(visual);

    expect(unknown).toContain('"CAMPINAS" (Campinas) isn\'t on the `brazil-states` map');
    expect(list).toContain("BR-AC = Acre");
    expect(list).toContain("BR-TO = Tocantins");
  });

  it("refuses a neighbor drawn only as context", () => {
    const context = baseMapIndex.europe?.regions.find((item) => !item.assignable);

    const visual: MapVisual = {
      ...regionsMap({ classes: [], scale: "categories", unit: null }),
      baseMapId: "europe",
      classes: [
        { label: "Membro", regions: [region(context?.id ?? "", context?.name ?? "")], upTo: null },
      ],
    };

    expect(check(visual, "en")[0]).toContain("drawn only as a neighbor");
  });

  it("catches a name that belongs to another region of the same map", () => {
    const states: MapVisual = {
      ...regionsMap({ classes: [], scale: "categories", unit: null }),
      baseMapId: "brazil-states",
      classes: [{ label: "Destaque", regions: [region("BR-PA", "Paraná")], upTo: null }],
    };

    expect(check(states)).toStrictEqual([
      expect.stringContaining('"BR-PA" (Paraná) is named like BR-PR (Paraná)'),
    ]);

    const countries: MapVisual = {
      ...states,
      baseMapId: "europe",
      classes: [
        {
          label: "Fundador",
          regions: [region("FR", "Alemanha"), region("IT", "Itália")],
          upTo: null,
        },
      ],
    };

    expect(check(countries)).toStrictEqual([expect.stringContaining('"FR" (Alemanha)')]);

    const ownName: MapVisual = {
      ...countries,
      classes: [{ label: "Fundador", regions: [region("DE", "Alemanha")], upTo: null }],
    };

    expect(check(ownName)).toStrictEqual([]);
  });

  it("sends back a region given two classes or two values", () => {
    const visual = regionsMap({
      classes: [
        {
          label: "Até 5%",
          regions: [
            ["BR-S", 3],
            ["BR-SE", 4],
            ["BR-CO", 5],
          ],
          upTo: 5,
        },
        {
          label: "Mais de 5%",
          regions: [
            ["BR-N", 7],
            ["BR-NE", 14],
            ["BR-S", 6],
          ],
          upTo: null,
        },
      ],
    });

    expect(check(visual)).toStrictEqual([
      'The map lists BR-S more than once ("Até 5%", "Mais de 5%") with different classes or values: give each region one entry.',
    ]);
  });

  it("asks for values on every region or none, and limits only where values need them", () => {
    const mixed = regionsMap({
      classes: [
        {
          label: "Até 5%",
          regions: [
            ["BR-S", 3],
            ["BR-SE", null],
            ["BR-CO", 5],
          ],
          upTo: 5,
        },
        {
          label: "Mais de 5%",
          regions: [
            ["BR-N", 7],
            ["BR-NE", 14],
          ],
          upTo: null,
        },
      ],
    });

    expect(check(mixed)).toStrictEqual([
      "Only some of the map's regions have a value: give every region its value, or none of them.",
    ]);

    const missingLimit = regionsMap({
      classes: [
        {
          label: "Até 5%",
          regions: [
            ["BR-S", 3],
            ["BR-SE", 4],
          ],
          upTo: 5,
        },
        {
          label: "5% a 10%",
          regions: [
            ["BR-N", 7],
            ["BR-CO", 6],
          ],
          upTo: null,
        },
        { label: "Mais de 10%", regions: [["BR-NE", 14]], upTo: null },
      ],
    });

    expect(check(missingLimit)).toStrictEqual([
      expect.stringContaining("Only some of the map's ranges have `upTo`"),
    ]);

    const disordered = regionsMap({
      classes: [
        {
          label: "Até 5%",
          regions: [
            ["BR-S", 3],
            ["BR-SE", 4],
          ],
          upTo: 5,
        },
        { label: "Até 20%", regions: [["BR-NE", 14]], upTo: 20 },
        {
          label: "Até 10%",
          regions: [
            ["BR-N", 7],
            ["BR-CO", 6],
          ],
          upTo: 10,
        },
        { label: "Mais", regions: [["BR-NE", 30]], upTo: null },
      ],
    });

    expect(check(disordered)).toContain(
      "The map's ranges aren't in order: list them from the lowest to the highest, each `upTo` above the one before.",
    );

    const valuedCategories = regionsMap({
      classes: [{ label: "Destaque", regions: [["BR-SE", 4]], upTo: null }],
      scale: "categories",
    });

    expect(check(valuedCategories)).toStrictEqual([
      expect.stringContaining("categories carry values"),
    ]);
  });

  it("holds ranges to 2 to 5 classes, categories to 1 to 6, and labels to one each", () => {
    const oneRange = regionsMap({
      classes: [
        {
          label: "Tudo",
          regions: [
            ["BR-S", null],
            ["BR-SE", null],
            ["BR-N", null],
            ["BR-NE", null],
            ["BR-CO", null],
          ],
          upTo: null,
        },
      ],
      unit: null,
    });

    expect(check(oneRange)).toStrictEqual(["The map has 1 ranges; a ranges map has 2 to 5."]);

    const sameLabels = regionsMap({
      classes: [
        {
          label: "Alto",
          regions: [
            ["BR-S", null],
            ["BR-SE", null],
          ],
          upTo: null,
        },
        {
          label: "alto",
          regions: [
            ["BR-N", null],
            ["BR-NE", null],
            ["BR-CO", null],
          ],
          upTo: null,
        },
      ],
      unit: null,
    });

    expect(check(sameLabels)).toStrictEqual([
      expect.stringContaining("Two of the map's classes have the same label"),
    ]);

    const blankLabel = regionsMap({
      classes: [
        { label: " ", regions: [["BR-S", null]], upTo: null },
        { label: "Outras", regions: [["BR-SE", null]], upTo: null },
      ],
      scale: "categories",
      unit: null,
    });

    expect(check(blankLabel)).toStrictEqual([
      expect.stringContaining("A class of the map has no label"),
    ]);

    const unnamed: MapVisual = {
      baseMapId: "world",
      classes: [{ label: "Incluído", regions: [region("BR", " ")], upTo: null }],
      kind: "map",
      scale: "categories",
      source: null,
      title: "Países incluídos",
      unit: null,
    };

    expect(check(unnamed)).toStrictEqual([
      "The map's region BR has no name: give it the place's name.",
    ]);
  });

  it("sends back amounts in order written as categories, and keeps categories that only carry a number", () => {
    const amounts = regionsMap({
      classes: [
        { label: "Abaixo de 5%", regions: [["BR-S", null]], upTo: null },
        { label: "5%–10%", regions: [["BR-SE", null]], upTo: null },
        { label: "Acima de 10%", regions: [["BR-NE", null]], upTo: null },
      ],
      scale: "categories",
      unit: null,
    });

    expect(check(amounts)).toStrictEqual([expect.stringContaining("make it a `ranges` map")]);

    const zones = regionsMap({
      classes: [
        { label: "Zona 1", regions: [["BR-S", null]], upTo: null },
        { label: "Zona 2", regions: [["BR-SE", null]], upTo: null },
      ],
      scale: "categories",
      unit: null,
    });

    expect(check(zones)).toStrictEqual([]);
  });

  it("asks a ranges map of states or regions for every one of them, with DC optional", () => {
    const partial = regionsMap({
      classes: [
        {
          label: "Até 5%",
          regions: [
            ["BR-S", 3],
            ["BR-SE", 4],
          ],
          upTo: 5,
        },
        { label: "Mais de 5%", regions: [["BR-NE", 14]], upTo: null },
      ],
    });

    expect(check(partial)).toStrictEqual([
      expect.stringContaining("leaves out BR-N (North), BR-CO (Central-West):"),
    ]);

    const states = baseMapIndex["usa-states"]?.regions ?? [];
    const withoutDc = states.filter((item) => item.id !== "US-DC");

    const usa: MapVisual = {
      baseMapId: "usa-states",
      classes: [
        {
          label: "Leste",
          regions: withoutDc.slice(0, 25).map((item) => region(item.id, item.name)),
          upTo: null,
        },
        {
          label: "Oeste",
          regions: withoutDc.slice(25).map((item) => region(item.id, item.name)),
          upTo: null,
        },
      ],
      kind: "map",
      scale: "ranges",
      source: null,
      title: "Fusos",
      unit: null,
    };

    expect(withoutDc).toHaveLength(50);
    expect(check(usa, "en")).toStrictEqual([]);
  });
});

describe(formatThematicMapIds, () => {
  it("lists each thematic map's ids once, continents by what the world map lacks", () => {
    const ids = formatThematicMapIds();

    expect(ids).toContain("- brazil-regions: BR-N = North");
    expect(ids).toContain("US-CA = California");
    expect(ids).toContain("DE = Germany");
    expect(ids).toContain("- europe: its continent's countries, with the world map's ids, and ");
    expect(ids).not.toContain("world-continents");
  });
});
