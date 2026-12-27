import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { exampleData } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { validateActivity } from "../validate-activity";

function issues(content: object) {
  const result = validateActivity({ ...content, data: exampleData });
  return result.ok ? [] : result.issues;
}

describe("map explorer rules", () => {
  it("rejects a base map the player can't draw", () => {
    const content = structuredClone(activityContentFixtures.mapExplorer);
    content.fields.baseMapId = "paris-1789";

    expect(issues(content)).toStrictEqual([
      expect.objectContaining({ code: "unknownAsset", path: "fields.baseMapId" }),
    ]);
  });

  it("rejects a place outside its base map", () => {
    const content = structuredClone(activityContentFixtures.mapExplorer);

    content.fields.places = content.fields.places.map((place, index) =>
      index === 1 ? { ...place, latitude: 48.86, longitude: 2.35 } : place,
    );

    expect(issues(content)).toStrictEqual([
      expect.objectContaining({ code: "inconsistentFields", path: "fields.places.1" }),
    ]);
  });
});
