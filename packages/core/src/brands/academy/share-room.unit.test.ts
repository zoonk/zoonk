import { describe, expect, it } from "vitest";
import { shareRoom } from "./share-room";

describe(shareRoom, () => {
  it("keeps every small source whole beside one that would take all the room", () => {
    expect(shareRoom({ sizes: [900_000, 200, 1000], total: 6000 })).toStrictEqual([
      4800, 200, 1000,
    ]);
  });

  it("splits evenly between sources that are all too long", () => {
    expect(shareRoom({ sizes: [9000, 9000, 9000], total: 6000 })).toStrictEqual([2000, 2000, 2000]);
  });
});
