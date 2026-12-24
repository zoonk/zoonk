import { describe, expect, it } from "vitest";
import { getSamePlace } from "./same-place";

const PERSON = "/people/8acaf097-678e-7507-829d-3afb0fac9530";

describe(getSamePlace, () => {
  it("stays where they were when that page is theirs in the other school too", () => {
    expect(getSamePlace({ areas: { roles: "see" }, pathname: "/settings/roles" })).toBe(
      "/settings/roles",
    );
  });

  it("goes to the closest page that is, and never to another school's person", () => {
    expect(getSamePlace({ areas: { history: "see" }, pathname: "/settings/roles" })).toBe(
      "/settings",
    );

    expect(getSamePlace({ areas: { people: "change" }, pathname: PERSON })).toBe("/people");
  });

  it("goes to Today when nothing there is", () => {
    expect(getSamePlace({ areas: { people: "see" }, pathname: PERSON })).toBe("/today");
    expect(getSamePlace({ areas: {}, pathname: "/settings/history" })).toBe("/today");
    expect(getSamePlace({ areas: {}, pathname: "/" })).toBe("/today");
  });
});
