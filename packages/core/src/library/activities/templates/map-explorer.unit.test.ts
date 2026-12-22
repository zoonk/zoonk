import { activityContentFixtures, regionPractice } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { censoLiteracyTable } from "../../quality/_test-utils/data-tables";
import { checkActivityAnswer } from "../activity-answers";
import { checkDrawnActivityData, drawActivityData } from "../activity-data";
import { activityContentSchema } from "../activity-templates";
import { mapRegions, regionName } from "../map-regions";
import { validateActivity, validateExploreActivity } from "../validate-activity";

const fields = regionPractice.fields;
const target = { count: 2, ids: ["BR", "AR", "UY"] };

const valid = (ids: string[], count = 1) =>
  validateActivity({
    ...regionPractice,
    fields: { baseMapId: "brazil-regions", places: [], target: { count, ids } },
  }).ok;

describe("selecting map regions", () => {
  it("names BR-SE in Portuguese by the map the learner sees", () => {
    const names = new Intl.DisplayNames(["pt"], { type: "region" });

    const label = (map: string) =>
      mapRegions(map).flatMap((region) =>
        region.id === "BR-SE" ? [regionName(region, names)] : [],
      );

    expect(label("brazil-states")).toStrictEqual(["Sergipe"]);
    expect(label("brazil-regions")).toStrictEqual(["Sudeste"]);
  });

  it("accepts any requested number of distinct correct regions, even out of order", () => {
    const content = activityContentSchema.parse({
      ...regionPractice,
      fields: { ...fields, target },
    });

    const grade = (...ids: string[]) => checkActivityAnswer(content, { ids, kind: "selection" });

    expect(validateActivity(content).ok).toBe(true);
    expect(grade("UY", "AR")).toBe(true);
    expect(grade("BR", "AR")).toBe(true);
    expect(grade("BR", "BR")).toBe(false);
    expect(grade("BR")).toBe(false);
    expect(grade("AR", "BR", "UY")).toBe(false);
    expect(grade("AR", "US")).toBe(false);
  });

  it("refuses impossible, trivial or already marked targets", () => {
    expect(valid(["BR-N"])).toBe(true);
    expect(valid([])).toBe(false);
    expect(valid(["BR-N", "BR-S", "BR-CO", "BR-NE", "BR-SE"])).toBe(false);
    expect(valid(["BR-N", "BR-N"])).toBe(false);
    expect(valid(["BR-DF"])).toBe(false);
    expect(valid(["BR-N"], 2)).toBe(false);

    expect(
      validateActivity({
        ...regionPractice,
        fields: { ...fields, places: activityContentFixtures.mapExplorer.fields.places },
      }).ok,
    ).toBe(false);

    expect(validateExploreActivity({ fields, template: "mapExplorer" }).ok).toBe(false);
  });

  it("copies a published class verbatim and catches a changed class on review", () => {
    const table = censoLiteracyTable({
      observations: [
        { column: null, id: "a", printed: "Alta", row: "Sul", status: "value", value: null },
      ],
    });

    const content = {
      ...regionPractice,
      data: { observations: ["a"], table: table.id },
      fields: {
        baseMapId: "brazil-regions",
        places: [],
        target: { count: 1, ids: ["BR-S"], legend: [{ id: "BR-S" }] },
      },
    };

    const drawn = drawActivityData({ content, tables: [table] });

    expect(drawn.problems).toStrictEqual([]);

    const stored = activityContentSchema.parse(drawn.content);

    expect(stored.fields).toMatchObject({ target: { legend: [{ category: "Alta" }] } });
    expect(checkDrawnActivityData({ content: stored, tables: [table] })).toStrictEqual([]);

    table.observations = table.observations.map((cell) => ({ ...cell, printed: "Baixa" }));

    expect(checkDrawnActivityData({ content: stored, tables: [table] })).toHaveLength(1);
  });

  it("binds values to the right places and refuses invented or transposed cells", () => {
    const table = censoLiteracyTable();

    const content = {
      ...regionPractice,
      fields: {
        baseMapId: "brazil-regions",
        places: [],
        target: { count: 1, ids: ["BR-N"], legend: [{ id: "BR-N" }, { id: "BR-NE" }] },
      },
    };

    const draw = (...observations: string[]) =>
      drawActivityData({
        content: { ...content, data: { observations, table: table.id } },
        tables: [table],
      });

    const drawn = draw("o1", "o2");

    expect(drawn.problems).toStrictEqual([]);

    expect(drawn.content).toMatchObject({
      fields: { target: { legend: [{ value: 91.84 }, { value: 85.79 }], unit: "%" } },
    });

    expect(validateActivity(drawn.content).ok).toBe(true);
    expect(validateActivity({ ...content, data: { isExample: true } }).ok).toBe(false);
    expect(draw("o2", "o1").problems.length).toBeGreaterThan(0);
  });
});
