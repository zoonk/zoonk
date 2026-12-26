import { describe, expect, it } from "vitest";
import { normalizeMindMapRequest } from "./mind-map-request-schema";

const topic = {
  listable: true,
  scope: "topic" as const,
  scopeLine: "How plants turn light into food, for school.",
  searchTerms: ["photosynthesis", "chlorophyll", "photosynthesis", ""],
  title: "“Photosynthesis”",
};

describe(normalizeMindMapRequest, () => {
  it("keeps a topic's title without quotes and its search terms once", () => {
    expect(normalizeMindMapRequest(topic)).toStrictEqual({
      ...topic,
      searchTerms: ["photosynthesis", "chlorophyll"],
      title: "Photosynthesis",
    });
  });

  it.each(['Plato\'s "Republic"', "“Hamlet” and “Macbeth”"])(
    "keeps the quotes around a name inside the title %s",
    (title) => {
      expect(normalizeMindMapRequest({ ...topic, title }).title).toBe(title);
    },
  );

  it("keeps a topic without a title private, so nothing is shared from it", () => {
    expect(normalizeMindMapRequest({ ...topic, title: "  " })).toMatchObject({
      listable: false,
      scope: "personal",
      searchTerms: [],
    });
  });

  it("never lists or searches a personal map", () => {
    expect(
      normalizeMindMapRequest({ ...topic, scope: "personal", title: "My move to Lisbon" }),
    ).toMatchObject({ listable: false, scope: "personal", searchTerms: [] });
  });

  it("drops everything from a refused request", () => {
    expect(normalizeMindMapRequest({ ...topic, scope: "refused" })).toStrictEqual({
      listable: false,
      scope: "refused",
      scopeLine: "",
      searchTerms: [],
      title: "",
    });
  });
});
