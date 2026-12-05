import { describe, expect, it } from "vitest";
import { getActivityBaseMap, isOnBaseMap } from "./base-maps";

function mapOf(id: string) {
  const map = getActivityBaseMap(id);

  if (!map) {
    throw new Error(`Missing base map ${id}`);
  }

  return map;
}

describe(isOnBaseMap, () => {
  it("accepts places inside any of a map's areas, including its insets", () => {
    const usa = mapOf("usa-states");

    expect(isOnBaseMap(usa, { latitude: 40.71, longitude: -74.01 })).toBe(true);
    expect(isOnBaseMap(usa, { latitude: 21.31, longitude: -157.86 })).toBe(true);
    expect(isOnBaseMap(usa, { latitude: 61.22, longitude: -149.9 })).toBe(true);
  });
});
