import { describe, expect, it } from "vitest";
import { findBaseMapIds } from "./base-map-store";

describe(findBaseMapIds, () => {
  it("finds every base map a lesson names, in map visuals and map activities", () => {
    const lesson = {
      steps: [
        { content: { visual: { baseMapId: "brazil-states", kind: "map" } } },
        { content: { fields: { baseMapId: "europe-1914" }, template: "mapExplorer" } },
        { content: { visual: { kind: "chart" } } },
        { content: { visual: { baseMapId: "brazil-states", kind: "map" } } },
      ],
    };

    expect([...findBaseMapIds(lesson)]).toStrictEqual(["brazil-states", "europe-1914"]);
  });
});
